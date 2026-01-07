/**
 * Proto Generator - Converts CDS Service Definitions to Protocol Buffer (.proto) files
 *
 * This utility generates .proto files from CDS service models, enabling gRPC communication
 * based on CAP service definitions.
 */

const cds = require('@sap/cds');
const fs = require('fs');
const path = require('path');

class ProtoGenerator {
  /**
   * Generate .proto file content from a CDS service definition
   * @param {Object} service - CDS service definition
   * @param {Object} options - Generation options
   * @returns {String} - Generated .proto file content
   */
  static generateProto(service, options = {}) {
    const {
      package: packageName = 'cap.services',
      syntax = 'proto3'
    } = options;

    let proto = `syntax = "${syntax}";\n\n`;
    proto += `package ${packageName};\n\n`;

    // Add imports if needed
    proto += `import "google/protobuf/empty.proto";\n`;
    proto += `import "google/protobuf/timestamp.proto";\n\n`;

    // Generate message types from entities
    const messages = new Set();
    const messageDefinitions = [];

    // Process service operations
    if (service.operations) {
      for (const [actionName, action] of Object.entries(service.operations)) {
        const { params, returns } = this._analyzeOperation(action);

        // Generate request message
        const requestMsgName = `${this._capitalize(actionName)}Request`;
        if (params.length > 0) {
          messageDefinitions.push(this._generateMessage(requestMsgName, params));
          messages.add(requestMsgName);
        }

        // Generate response message
        const responseMsgName = `${this._capitalize(actionName)}Response`;
        if (returns) {
          messageDefinitions.push(this._generateMessage(responseMsgName, returns));
          messages.add(responseMsgName);
        }
      }
    }

    // Process entities as messages
    if (service.entities) {
      for (const [entityName, entity] of Object.entries(service.entities)) {
        const msgName = this._getMessageName(entityName);
        if (!messages.has(msgName)) {
          const fields = this._extractFields(entity);
          messageDefinitions.push(this._generateMessage(msgName, fields));
          messages.add(msgName);
        }
      }
    }

    // Add all message definitions
    proto += messageDefinitions.join('\n\n') + '\n\n';

    // Generate service definition
    proto += this._generateServiceDefinition(service);

    return proto;
  }

  /**
   * Generate a Protocol Buffer message definition
   * @private
   */
  static _generateMessage(name, fields) {
    let message = `message ${name} {\n`;

    if (Array.isArray(fields)) {
      fields.forEach((field, index) => {
        const fieldNumber = index + 1;
        message += `  ${field.type} ${field.name} = ${fieldNumber};\n`;
      });
    } else if (typeof fields === 'object') {
      let fieldNumber = 1;
      for (const [fieldName, fieldDef] of Object.entries(fields)) {
        const protoType = this._cdsTypeToProtoType(fieldDef);
        message += `  ${protoType} ${fieldName} = ${fieldNumber};\n`;
        fieldNumber++;
      }
    }

    message += `}`;
    return message;
  }

  /**
   * Generate service definition with RPC methods
   * @private
   */
  static _generateServiceDefinition(service) {
    const serviceName = this._getServiceName(service);
    let serviceDef = `service ${serviceName} {\n`;

    // Add CRUD operations for entities
    if (service.entities) {
      for (const [entityName, entity] of Object.entries(service.entities)) {
        const msgName = this._getMessageName(entityName);

        // Create operation
        serviceDef += `  rpc Create${msgName}(${msgName}) returns (${msgName});\n`;

        // Read operation
        serviceDef += `  rpc Read${msgName}(ReadRequest) returns (${msgName});\n`;

        // Update operation
        serviceDef += `  rpc Update${msgName}(${msgName}) returns (${msgName});\n`;

        // Delete operation
        serviceDef += `  rpc Delete${msgName}(DeleteRequest) returns (google.protobuf.Empty);\n`;

        // List operation
        serviceDef += `  rpc List${msgName}(ListRequest) returns (${msgName}List);\n`;
      }
    }

    // Add custom actions/functions
    if (service.operations) {
      for (const [actionName, action] of Object.entries(service.operations)) {
        const requestType = action.params && Object.keys(action.params).length > 0
          ? `${this._capitalize(actionName)}Request`
          : 'google.protobuf.Empty';

        const responseType = action.returns
          ? `${this._capitalize(actionName)}Response`
          : 'google.protobuf.Empty';

        serviceDef += `  rpc ${this._capitalize(actionName)}(${requestType}) returns (${responseType});\n`;
      }
    }

    serviceDef += `}`;
    return serviceDef;
  }

  /**
   * Extract fields from a CDS entity
   * @private
   */
  static _extractFields(entity) {
    const fields = {};

    if (entity.elements) {
      for (const [elemName, elem] of Object.entries(entity.elements)) {
        fields[elemName] = elem;
      }
    }

    return fields;
  }

  /**
   * Analyze operation parameters and return type
   * @private
   */
  static _analyzeOperation(operation) {
    const params = [];
    const returns = [];

    if (operation.params) {
      for (const [paramName, paramDef] of Object.entries(operation.params)) {
        params.push({
          name: paramName,
          type: this._cdsTypeToProtoType(paramDef)
        });
      }
    }

    if (operation.returns) {
      if (operation.returns.items) {
        // Array return type
        returns.push({
          name: 'items',
          type: `repeated ${this._cdsTypeToProtoType(operation.returns.items)}`
        });
      } else {
        returns.push({
          name: 'value',
          type: this._cdsTypeToProtoType(operation.returns)
        });
      }
    }

    return { params, returns };
  }

  /**
   * Convert CDS type to Protocol Buffer type
   * @private
   */
  static _cdsTypeToProtoType(cdsType) {
    if (typeof cdsType === 'string') {
      return this._mapCdsTypeString(cdsType);
    }

    if (!cdsType || !cdsType.type) {
      return 'string';
    }

    const type = cdsType.type;

    // Handle associations
    if (type === 'cds.Association' || type === 'cds.Composition') {
      return this._getMessageName(cdsType.target);
    }

    return this._mapCdsTypeString(type);
  }

  /**
   * Map CDS type string to proto type
   * @private
   */
  static _mapCdsTypeString(typeString) {
    const typeMap = {
      'cds.String': 'string',
      'cds.Integer': 'int32',
      'cds.Integer64': 'int64',
      'cds.Double': 'double',
      'cds.Decimal': 'double',
      'cds.Boolean': 'bool',
      'cds.Date': 'string',
      'cds.Time': 'string',
      'cds.DateTime': 'google.protobuf.Timestamp',
      'cds.Timestamp': 'google.protobuf.Timestamp',
      'cds.UUID': 'string',
      'cds.Binary': 'bytes',
      'String': 'string',
      'Integer': 'int32',
      'Integer64': 'int64',
      'Double': 'double',
      'Decimal': 'double',
      'Boolean': 'bool',
      'Date': 'string',
      'Time': 'string',
      'DateTime': 'google.protobuf.Timestamp',
      'Timestamp': 'google.protobuf.Timestamp',
      'UUID': 'string',
      'Binary': 'bytes'
    };

    return typeMap[typeString] || 'string';
  }

  /**
   * Get service name from CDS service
   * @private
   */
  static _getServiceName(service) {
    if (service.name) {
      return service.name.replace(/\./g, '_');
    }
    return 'CAPService';
  }

  /**
   * Get message name from entity name
   * @private
   */
  static _getMessageName(entityName) {
    return entityName.split('.').pop();
  }

  /**
   * Capitalize first letter
   * @private
   */
  static _capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /**
   * Save proto file to disk
   * @param {String} content - Proto file content
   * @param {String} outputPath - Output file path
   */
  static saveProtoFile(content, outputPath) {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, content, 'utf8');
  }

  /**
   * Generate common message types
   * @returns {String} - Common proto messages
   */
  static generateCommonMessages() {
    return `
message ReadRequest {
  string id = 1;
}

message DeleteRequest {
  string id = 1;
}

message ListRequest {
  int32 limit = 1;
  int32 offset = 2;
  string filter = 3;
  string orderBy = 4;
}

message Error {
  string code = 1;
  string message = 2;
  map<string, string> details = 3;
}
`;
  }
}

module.exports = ProtoGenerator;
