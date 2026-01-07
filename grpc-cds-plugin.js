/**
 * gRPC Plugin for SAP Cloud Application Programming Model (CAP)
 *
 * This plugin enables gRPC support in CAP applications, allowing services to:
 * - Serve gRPC endpoints (server mode)
 * - Consume external gRPC services (client mode)
 *
 * @module @cap-js/grpc
 */

const cds = require('@sap/cds');
const GrpcServerService = require('./lib-grpc/GrpcServerService');
const GrpcClientService = require('./lib-grpc/GrpcClientService');

/**
 * Plugin initialization
 * This function is called during CDS bootstrap
 */
cds.on('bootstrap', async (app) => {
  const grpcConfig = cds.env.requires || {};

  // Register gRPC Server if configured
  if (grpcConfig['grpc-server']) {
    console.log('[gRPC Plugin] Registering gRPC Server...');

    cds.env.requires['grpc-server'] = {
      kind: 'grpc-server',
      impl: GrpcServerService,
      ...grpcConfig['grpc-server']
    };
  }

  // Register gRPC Client if configured
  if (grpcConfig['grpc-client']) {
    console.log('[gRPC Plugin] Registering gRPC Client...');

    cds.env.requires['grpc-client'] = {
      kind: 'grpc-client',
      impl: GrpcClientService,
      ...grpcConfig['grpc-client']
    };
  }
});

/**
 * Start gRPC server after CAP services are loaded
 */
cds.on('served', async (services) => {
  // Check if gRPC server is configured
  const grpcServerConfig = cds.env.requires['grpc-server'];
  if (grpcServerConfig) {
    try {
      // Get or create gRPC server service
      let grpcServer = await cds.connect.to('grpc-server');

      // If not connected, create new instance
      if (!grpcServer) {
        grpcServer = new GrpcServerService('grpc-server', grpcServerConfig);
        await grpcServer.init();
      }

      // Start the gRPC server
      await grpcServer.serve();

      console.log('[gRPC Plugin] gRPC Server started successfully');
    } catch (error) {
      console.error('[gRPC Plugin] Failed to start gRPC Server:', error);
    }
  }

  // Initialize gRPC clients
  const grpcClientConfig = cds.env.requires['grpc-client'];
  if (grpcClientConfig) {
    try {
      let grpcClient = await cds.connect.to('grpc-client');

      if (!grpcClient) {
        grpcClient = new GrpcClientService('grpc-client', grpcClientConfig);
        await grpcClient.init();
      }

      console.log('[gRPC Plugin] gRPC Client initialized successfully');
    } catch (error) {
      console.error('[gRPC Plugin] Failed to initialize gRPC Client:', error);
    }
  }
});

/**
 * Graceful shutdown
 */
cds.on('shutdown', async () => {
  console.log('[gRPC Plugin] Shutting down gRPC services...');

  try {
    const grpcServer = await cds.connect.to('grpc-server');
    if (grpcServer && grpcServer.shutdown) {
      await grpcServer.shutdown();
    }
  } catch (error) {
    console.error('[gRPC Plugin] Error shutting down server:', error);
  }

  try {
    const grpcClient = await cds.connect.to('grpc-client');
    if (grpcClient && grpcClient.disconnect) {
      await grpcClient.disconnect();
    }
  } catch (error) {
    console.error('[gRPC Plugin] Error disconnecting client:', error);
  }
});

/**
 * Export service classes for direct usage
 */
module.exports = {
  GrpcServerService,
  GrpcClientService
};
