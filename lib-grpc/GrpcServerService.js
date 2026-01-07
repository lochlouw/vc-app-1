/**
 * gRPC Server Service for SAP Cloud Application Programming Model
 *
 * This service exposes CDS services as gRPC endpoints, allowing external clients
 * to interact with CAP services via Protocol Buffers and gRPC.
 */

const cds = require('@sap/cds');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const ProtoGenerator = require('./proto-generator');
const path = require('path');
const fs = require('fs');

class GrpcServerService extends cds.Service {
  /**
   * Initialize the gRPC server service
   */
  async init() {
    await super.init();

    this.server = null;
    this.services = new Map();

    const config = this.options || cds.env.requires['grpc-server'] || {};
    this.config = {
      host: config.host || '0.0.0.0',
      port: config.port || 50051,
      credentials: config.credentials || 'insecure',
      protoPath: config.protoPath || path.join(process.cwd(), 'proto'),
      autoGenerate: config.autoGenerate !== false,
      packageName: config.packageName || 'cap.services',
      ...config
    };

    console.log(`[gRPC Server] Initialized with config:`, this.config);
  }

  /**
   * Start the gRPC server
   */
  async serve() {
    try {
      // Ensure proto directory exists
      if (!fs.existsSync(this.config.protoPath)) {
        fs.mkdirSync(this.config.protoPath, { recursive: true });
      }

      // Generate proto files if auto-generation is enabled
      if (this.config.autoGenerate) {
        await this.generateProtoFiles();
      }

      // Create gRPC server
      this.server = new grpc.Server();

      // Load and register all services
      await this.loadServices();

      // Bind server to port
      const address = `${this.config.host}:${this.config.port}`;
      const credentials = this._getServerCredentials();

      return new Promise((resolve, reject) => {
        this.server.bindAsync(address, credentials, (error, port) => {
          if (error) {
            console.error(`[gRPC Server] Failed to bind: ${error.message}`);
            reject(error);
          } else {
            console.log(`[gRPC Server] Server running at ${address}`);
            resolve(port);
          }
        });
      });
    } catch (error) {
      console.error(`[gRPC Server] Error starting server:`, error);
      throw error;
    }
  }

  /**
   * Generate proto files from CDS services
   */
  async generateProtoFiles() {
    console.log('[gRPC Server] Generating proto files from CDS model...');

    const model = cds.model;
    if (!model) {
      console.warn('[gRPC Server] No CDS model found, skipping proto generation');
      return;
    }

    // Generate proto for each service
    for (const [serviceName, service] of Object.entries(model.definitions)) {
      if (service.kind === 'service') {
        try {
          const protoContent = ProtoGenerator.generateProto(service, {
            package: this.config.packageName,
            syntax: 'proto3'
          });

          // Add common messages
          const commonMessages = ProtoGenerator.generateCommonMessages();
          const fullProto = protoContent.replace(
            'import "google/protobuf/timestamp.proto";',
            `import "google/protobuf/timestamp.proto";\n${commonMessages}`
          );

          const fileName = `${serviceName.replace(/\./g, '_')}.proto`;
          const filePath = path.join(this.config.protoPath, fileName);

          ProtoGenerator.saveProtoFile(fullProto, filePath);
          console.log(`[gRPC Server] Generated proto file: ${fileName}`);
        } catch (error) {
          console.error(`[gRPC Server] Error generating proto for ${serviceName}:`, error);
        }
      }
    }
  }

  /**
   * Load and register gRPC services
   */
  async loadServices() {
    const protoFiles = fs.readdirSync(this.config.protoPath)
      .filter(f => f.endsWith('.proto'));

    for (const protoFile of protoFiles) {
      try {
        await this.loadService(path.join(this.config.protoPath, protoFile));
      } catch (error) {
        console.error(`[gRPC Server] Error loading service ${protoFile}:`, error);
      }
    }
  }

  /**
   * Load a single gRPC service from proto file
   */
  async loadService(protoPath) {
    const packageDefinition = protoLoader.loadSync(protoPath, {
      keepCase: true,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true
    });

    const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);

    // Navigate to the package
    const packageParts = this.config.packageName.split('.');
    let pkg = protoDescriptor;
    for (const part of packageParts) {
      pkg = pkg[part];
      if (!pkg) {
        throw new Error(`Package ${this.config.packageName} not found in proto file`);
      }
    }

    // Register each service in the package
    for (const [serviceName, ServiceClass] of Object.entries(pkg)) {
      if (ServiceClass.service) {
        const implementation = this._createServiceImplementation(ServiceClass.service);
        this.server.addService(ServiceClass.service, implementation);
        this.services.set(serviceName, ServiceClass);
        console.log(`[gRPC Server] Registered service: ${serviceName}`);
      }
    }
  }

  /**
   * Create gRPC service implementation from CDS service
   */
  _createServiceImplementation(serviceDefinition) {
    const implementation = {};

    for (const [methodName, methodDef] of Object.entries(serviceDefinition)) {
      implementation[methodName] = async (call, callback) => {
        try {
          const result = await this._handleRequest(methodName, call.request, call.metadata);
          callback(null, result);
        } catch (error) {
          const grpcError = this._createGrpcError(error);
          callback(grpcError);
        }
      };
    }

    return implementation;
  }

  /**
   * Handle gRPC request and delegate to CDS service
   */
  async _handleRequest(methodName, request, metadata) {
    console.log(`[gRPC Server] Handling request: ${methodName}`, request);

    // Parse method name to determine operation
    const { operation, entity } = this._parseMethodName(methodName);

    // Get the CDS service
    const cdsService = this._getCdsService(entity);
    if (!cdsService) {
      throw new Error(`CDS service not found for entity: ${entity}`);
    }

    // Execute operation
    let result;
    switch (operation) {
      case 'Create':
        result = await cdsService.create(entity).entries(request);
        break;
      case 'Read':
        result = await cdsService.read(entity, request.id);
        break;
      case 'Update':
        result = await cdsService.update(entity).with(request);
        break;
      case 'Delete':
        await cdsService.delete(entity, request.id);
        result = {};
        break;
      case 'List':
        const query = cdsService.read(entity);
        if (request.limit) query.limit(request.limit);
        if (request.offset) query.offset(request.offset);
        result = { items: await query };
        break;
      default:
        // Custom action/function
        result = await cdsService.send(methodName, request);
    }

    return result || {};
  }

  /**
   * Parse gRPC method name to extract operation and entity
   */
  _parseMethodName(methodName) {
    const match = methodName.match(/^(Create|Read|Update|Delete|List)(.+)$/);
    if (match) {
      return {
        operation: match[1],
        entity: match[2]
      };
    }
    return {
      operation: 'Custom',
      entity: methodName
    };
  }

  /**
   * Get CDS service for entity
   */
  _getCdsService(entityName) {
    // Try to find service that contains this entity
    for (const service of cds.services) {
      if (service.entities && service.entities[entityName]) {
        return service;
      }
    }
    return null;
  }

  /**
   * Create gRPC error from JavaScript error
   */
  _createGrpcError(error) {
    let code = grpc.status.UNKNOWN;

    if (error.code === 404 || error.message.includes('not found')) {
      code = grpc.status.NOT_FOUND;
    } else if (error.code === 400 || error.message.includes('invalid')) {
      code = grpc.status.INVALID_ARGUMENT;
    } else if (error.code === 401 || error.message.includes('unauthorized')) {
      code = grpc.status.UNAUTHENTICATED;
    } else if (error.code === 403 || error.message.includes('forbidden')) {
      code = grpc.status.PERMISSION_DENIED;
    }

    return {
      code,
      message: error.message,
      details: error.stack
    };
  }

  /**
   * Get server credentials based on configuration
   */
  _getServerCredentials() {
    if (this.config.credentials === 'insecure') {
      return grpc.ServerCredentials.createInsecure();
    }

    if (this.config.credentials.key && this.config.credentials.cert) {
      const keyPath = this.config.credentials.key;
      const certPath = this.config.credentials.cert;
      const caPath = this.config.credentials.ca;

      const serverKey = fs.readFileSync(keyPath);
      const serverCert = fs.readFileSync(certPath);
      const ca = caPath ? fs.readFileSync(caPath) : null;

      return grpc.ServerCredentials.createSsl(
        ca,
        [{ private_key: serverKey, cert_chain: serverCert }],
        true
      );
    }

    return grpc.ServerCredentials.createInsecure();
  }

  /**
   * Shutdown the gRPC server
   */
  async shutdown() {
    if (this.server) {
      return new Promise((resolve) => {
        this.server.tryShutdown(() => {
          console.log('[gRPC Server] Server shut down successfully');
          resolve();
        });
      });
    }
  }
}

module.exports = GrpcServerService;
