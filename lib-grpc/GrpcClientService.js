/**
 * gRPC Client Service for SAP Cloud Application Programming Model
 *
 * This service allows CAP applications to consume external gRPC services,
 * providing a bridge between CDS services and remote gRPC endpoints.
 */

const cds = require('@sap/cds');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');
const fs = require('fs');

class GrpcClientService extends cds.Service {
  /**
   * Initialize the gRPC client service
   */
  async init() {
    await super.init();

    this.clients = new Map();
    this.stubs = new Map();

    const config = this.options || cds.env.requires['grpc-client'] || {};
    this.config = {
      protoPath: config.protoPath || path.join(process.cwd(), 'proto'),
      endpoints: config.endpoints || {},
      credentials: config.credentials || 'insecure',
      timeout: config.timeout || 30000,
      retries: config.retries || 3,
      packageName: config.packageName || 'cap.services',
      ...config
    };

    console.log(`[gRPC Client] Initialized with config:`, this.config);

    // Initialize clients for configured endpoints
    await this.initializeClients();
  }

  /**
   * Initialize gRPC clients for all configured endpoints
   */
  async initializeClients() {
    for (const [serviceName, endpoint] of Object.entries(this.config.endpoints)) {
      try {
        await this.createClient(serviceName, endpoint);
        console.log(`[gRPC Client] Created client for service: ${serviceName}`);
      } catch (error) {
        console.error(`[gRPC Client] Error creating client for ${serviceName}:`, error);
      }
    }
  }

  /**
   * Create a gRPC client for a specific service
   * @param {String} serviceName - Name of the service
   * @param {Object} endpoint - Endpoint configuration
   */
  async createClient(serviceName, endpoint) {
    const {
      address,
      protoFile,
      credentials,
      options = {}
    } = typeof endpoint === 'string' ? { address: endpoint } : endpoint;

    if (!address) {
      throw new Error(`No address specified for service: ${serviceName}`);
    }

    // Determine proto file path
    const protoPath = protoFile
      ? path.join(this.config.protoPath, protoFile)
      : path.join(this.config.protoPath, `${serviceName}.proto`);

    if (!fs.existsSync(protoPath)) {
      throw new Error(`Proto file not found: ${protoPath}`);
    }

    // Load proto file
    const packageDefinition = protoLoader.loadSync(protoPath, {
      keepCase: true,
      longs: String,
      enums: String,
      defaults: true,
      oneofs: true,
      ...options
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

    // Find the service constructor
    const ServiceConstructor = pkg[serviceName];
    if (!ServiceConstructor) {
      throw new Error(`Service ${serviceName} not found in package ${this.config.packageName}`);
    }

    // Create client credentials
    const clientCredentials = this._getClientCredentials(credentials);

    // Create gRPC client
    const client = new ServiceConstructor(address, clientCredentials, {
      'grpc.max_receive_message_length': 100 * 1024 * 1024, // 100MB
      'grpc.max_send_message_length': 100 * 1024 * 1024,
      ...options
    });

    this.clients.set(serviceName, client);

    // Create method stubs for easier invocation
    const stub = this._createStub(serviceName, client);
    this.stubs.set(serviceName, stub);

    return client;
  }

  /**
   * Create a stub object with promisified methods
   * @private
   */
  _createStub(serviceName, client) {
    const stub = {};
    const proto = Object.getPrototypeOf(client);

    for (const methodName of Object.getOwnPropertyNames(proto)) {
      if (methodName === 'constructor' || methodName.startsWith('_')) {
        continue;
      }

      const method = client[methodName];
      if (typeof method === 'function') {
        // Promisify the method
        stub[methodName] = this._promisifyMethod(client, methodName);
      }
    }

    return stub;
  }

  /**
   * Promisify a gRPC client method
   * @private
   */
  _promisifyMethod(client, methodName) {
    return (request, metadata = new grpc.Metadata(), options = {}) => {
      return new Promise((resolve, reject) => {
        const deadline = Date.now() + (options.timeout || this.config.timeout);
        const callOptions = { deadline, ...options };

        client[methodName](request, metadata, callOptions, (error, response) => {
          if (error) {
            reject(this._enhanceError(error, methodName));
          } else {
            resolve(response);
          }
        });
      });
    };
  }

  /**
   * Call a gRPC method with automatic retries
   * @param {String} serviceName - Name of the service
   * @param {String} methodName - Name of the method
   * @param {Object} request - Request payload
   * @param {Object} options - Call options
   */
  async call(serviceName, methodName, request, options = {}) {
    const stub = this.stubs.get(serviceName);
    if (!stub) {
      throw new Error(`No client found for service: ${serviceName}`);
    }

    const method = stub[methodName];
    if (!method) {
      throw new Error(`Method ${methodName} not found in service ${serviceName}`);
    }

    let lastError;
    const retries = options.retries !== undefined ? options.retries : this.config.retries;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const metadata = this._createMetadata(options.metadata);
        const result = await method(request, metadata, options);

        console.log(`[gRPC Client] Call successful: ${serviceName}.${methodName}`);
        return result;
      } catch (error) {
        lastError = error;
        console.warn(
          `[gRPC Client] Call failed (attempt ${attempt + 1}/${retries + 1}): ${serviceName}.${methodName}`,
          error.message
        );

        if (attempt < retries && this._isRetryable(error)) {
          await this._delay(this._calculateBackoff(attempt));
        } else {
          break;
        }
      }
    }

    throw lastError;
  }

  /**
   * Create streaming call
   * @param {String} serviceName - Name of the service
   * @param {String} methodName - Name of the method
   * @param {Object} options - Call options
   */
  createStream(serviceName, methodName, options = {}) {
    const client = this.clients.get(serviceName);
    if (!client) {
      throw new Error(`No client found for service: ${serviceName}`);
    }

    const method = client[methodName];
    if (!method) {
      throw new Error(`Method ${methodName} not found in service ${serviceName}`);
    }

    const metadata = this._createMetadata(options.metadata);
    const deadline = Date.now() + (options.timeout || this.config.timeout);

    return method.call(client, metadata, { deadline, ...options });
  }

  /**
   * Server streaming call
   * @param {String} serviceName - Name of the service
   * @param {String} methodName - Name of the method
   * @param {Object} request - Request payload
   * @param {Function} onData - Callback for each data chunk
   * @param {Object} options - Call options
   */
  async streamFromServer(serviceName, methodName, request, onData, options = {}) {
    const stream = this.createStream(serviceName, methodName, options);

    return new Promise((resolve, reject) => {
      const results = [];

      stream.on('data', (data) => {
        results.push(data);
        if (onData) {
          onData(data);
        }
      });

      stream.on('end', () => {
        resolve(results);
      });

      stream.on('error', (error) => {
        reject(this._enhanceError(error, methodName));
      });

      stream.write(request);
      stream.end();
    });
  }

  /**
   * Client streaming call
   * @param {String} serviceName - Name of the service
   * @param {String} methodName - Name of the method
   * @param {Array} requests - Array of request payloads
   * @param {Object} options - Call options
   */
  async streamToServer(serviceName, methodName, requests, options = {}) {
    const stream = this.createStream(serviceName, methodName, options);

    return new Promise((resolve, reject) => {
      stream.on('end', resolve);
      stream.on('error', (error) => {
        reject(this._enhanceError(error, methodName));
      });

      for (const request of requests) {
        stream.write(request);
      }
      stream.end();
    });
  }

  /**
   * Get client credentials based on configuration
   * @private
   */
  _getClientCredentials(credConfig) {
    const config = credConfig || this.config.credentials;

    if (config === 'insecure') {
      return grpc.credentials.createInsecure();
    }

    if (typeof config === 'object') {
      if (config.ca || config.cert || config.key) {
        const ca = config.ca ? fs.readFileSync(config.ca) : null;
        const cert = config.cert ? fs.readFileSync(config.cert) : null;
        const key = config.key ? fs.readFileSync(config.key) : null;

        return grpc.credentials.createSsl(ca, key, cert);
      }
    }

    return grpc.credentials.createInsecure();
  }

  /**
   * Create metadata from object
   * @private
   */
  _createMetadata(metadataObj = {}) {
    const metadata = new grpc.Metadata();

    for (const [key, value] of Object.entries(metadataObj)) {
      metadata.add(key, value);
    }

    return metadata;
  }

  /**
   * Check if error is retryable
   * @private
   */
  _isRetryable(error) {
    const retryableCodes = [
      grpc.status.UNAVAILABLE,
      grpc.status.DEADLINE_EXCEEDED,
      grpc.status.RESOURCE_EXHAUSTED,
      grpc.status.ABORTED
    ];

    return retryableCodes.includes(error.code);
  }

  /**
   * Calculate exponential backoff delay
   * @private
   */
  _calculateBackoff(attempt) {
    const baseDelay = 100;
    const maxDelay = 5000;
    const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
    return delay + Math.random() * 100;
  }

  /**
   * Delay helper
   * @private
   */
  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Enhance error with additional context
   * @private
   */
  _enhanceError(error, methodName) {
    error.method = methodName;
    error.timestamp = new Date().toISOString();
    return error;
  }

  /**
   * Close all client connections
   */
  async disconnect() {
    console.log('[gRPC Client] Closing all connections...');

    for (const [serviceName, client] of this.clients.entries()) {
      try {
        client.close();
        console.log(`[gRPC Client] Closed connection to: ${serviceName}`);
      } catch (error) {
        console.error(`[gRPC Client] Error closing ${serviceName}:`, error);
      }
    }

    this.clients.clear();
    this.stubs.clear();
  }
}

module.exports = GrpcClientService;
