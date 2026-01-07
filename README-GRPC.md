# @cap-js/grpc - gRPC Plugin for SAP Cloud Application Programming Model

A comprehensive gRPC plugin for SAP CAP that enables you to:
- **Serve gRPC services** - Expose your CDS services as gRPC endpoints
- **Consume gRPC services** - Call external gRPC services from your CAP application

## Features

✨ **Automatic Protocol Buffer Generation** - Convert CDS service definitions to `.proto` files automatically

🚀 **Full Server Support** - Expose CAP services via gRPC with automatic request/response mapping

🔌 **Client Integration** - Consume external gRPC services with automatic retries and connection pooling

🔄 **Streaming Support** - Server streaming, client streaming, and bidirectional streaming

🔐 **Security** - Support for TLS/SSL encryption and authentication

⚡ **Performance** - Built on @grpc/grpc-js for optimal performance

## Installation

```bash
npm install @cap-js/grpc
```

### Peer Dependencies

This plugin requires `@sap/cds` version 8.0.0 or higher:

```bash
npm install @sap/cds@latest
```

## Quick Start

### 1. Serving gRPC Services (Server Mode)

Configure your CAP application to expose services via gRPC:

**package.json**
```json
{
  "cds": {
    "requires": {
      "grpc-server": {
        "kind": "grpc-server",
        "port": 50051,
        "host": "0.0.0.0",
        "autoGenerate": true
      }
    }
  }
}
```

**Define your CDS service** (srv/catalog-service.cds):
```cds
service CatalogService {
  entity Books {
    key ID : UUID;
    title  : String;
    author : String;
    price  : Decimal;
  }

  action submitOrder(bookID: UUID, quantity: Integer) returns { orderID: UUID };
}
```

**Start your application:**
```bash
cds watch
```

Your CDS service is now available via gRPC on port 50051!

### 2. Consuming gRPC Services (Client Mode)

Configure your CAP application to call external gRPC services:

**package.json**
```json
{
  "cds": {
    "requires": {
      "grpc-client": {
        "kind": "grpc-client",
        "endpoints": {
          "ProductService": {
            "address": "localhost:50052",
            "protoFile": "ProductService.proto"
          }
        }
      }
    }
  }
}
```

**Use the gRPC client in your service:**
```javascript
const cds = require('@sap/cds');

module.exports = class OrderService extends cds.ApplicationService {
  async init() {
    const grpcClient = await cds.connect.to('grpc-client');

    this.on('createOrder', async (req) => {
      // Call external gRPC service
      const product = await grpcClient.call(
        'ProductService',
        'GetProduct',
        { id: req.data.productID }
      );

      // Process order with product info
      return {
        orderID: cds.utils.uuid(),
        product: product.name,
        price: product.price
      };
    });

    await super.init();
  }
};
```

## Configuration

### Server Configuration

Configure the gRPC server in your `package.json` or `.cdsrc.json`:

```json
{
  "cds": {
    "requires": {
      "grpc-server": {
        "kind": "grpc-server",
        "host": "0.0.0.0",
        "port": 50051,
        "protoPath": "./proto",
        "packageName": "cap.services",
        "autoGenerate": true,
        "credentials": "insecure"
      }
    }
  }
}
```

#### Server Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `host` | String | `"0.0.0.0"` | Host address to bind |
| `port` | Number | `50051` | Port to listen on |
| `protoPath` | String | `"./proto"` | Directory for .proto files |
| `packageName` | String | `"cap.services"` | Protocol Buffer package name |
| `autoGenerate` | Boolean | `true` | Auto-generate .proto from CDS |
| `credentials` | String/Object | `"insecure"` | Security credentials |

#### TLS/SSL Configuration

For secure connections, configure credentials:

```json
{
  "credentials": {
    "key": "./certs/server-key.pem",
    "cert": "./certs/server-cert.pem",
    "ca": "./certs/ca-cert.pem"
  }
}
```

### Client Configuration

Configure gRPC clients in your `package.json`:

```json
{
  "cds": {
    "requires": {
      "grpc-client": {
        "kind": "grpc-client",
        "protoPath": "./proto",
        "packageName": "cap.services",
        "timeout": 30000,
        "retries": 3,
        "endpoints": {
          "ServiceName": {
            "address": "service.example.com:443",
            "protoFile": "service.proto",
            "credentials": {
              "ca": "./certs/ca.pem"
            }
          }
        }
      }
    }
  }
}
```

#### Client Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `protoPath` | String | `"./proto"` | Directory containing .proto files |
| `packageName` | String | `"cap.services"` | Package name in .proto files |
| `timeout` | Number | `30000` | Default timeout in milliseconds |
| `retries` | Number | `3` | Number of retry attempts |
| `endpoints` | Object | `{}` | Service endpoint configurations |
| `credentials` | String/Object | `"insecure"` | Default credentials |

## Advanced Usage

### Using the gRPC Client

#### Basic Call

```javascript
const grpcClient = await cds.connect.to('grpc-client');

const response = await grpcClient.call(
  'ServiceName',
  'MethodName',
  { param1: 'value1', param2: 'value2' }
);
```

#### With Custom Options

```javascript
const response = await grpcClient.call(
  'ServiceName',
  'MethodName',
  { id: 123 },
  {
    timeout: 5000,
    retries: 5,
    metadata: {
      'authorization': 'Bearer token',
      'custom-header': 'value'
    }
  }
);
```

#### Server Streaming

```javascript
const results = await grpcClient.streamFromServer(
  'ServiceName',
  'StreamingMethod',
  { query: 'search term' },
  (data) => {
    console.log('Received:', data);
  }
);
```

#### Client Streaming

```javascript
const requests = [
  { data: 'chunk1' },
  { data: 'chunk2' },
  { data: 'chunk3' }
];

await grpcClient.streamToServer(
  'ServiceName',
  'UploadMethod',
  requests
);
```

### Manual Proto Generation

While the plugin auto-generates .proto files, you can also generate them manually:

```javascript
const ProtoGenerator = require('@cap-js/grpc/lib-grpc/proto-generator');
const cds = require('@sap/cds');

// Load your CDS model
const csn = await cds.load('srv/my-service.cds');

// Generate proto for a specific service
const service = csn.definitions['MyService'];
const proto = ProtoGenerator.generateProto(service, {
  package: 'my.company.services',
  syntax: 'proto3'
});

// Save to file
ProtoGenerator.saveProtoFile(proto, './proto/my-service.proto');
```

### Custom Service Implementation

You can extend the gRPC server for custom behavior:

```javascript
const { GrpcServerService } = require('@cap-js/grpc');

class CustomGrpcServer extends GrpcServerService {
  async _handleRequest(methodName, request, metadata) {
    // Add custom logging
    console.log(`Handling: ${methodName}`, request);

    // Add custom authentication
    const token = metadata.get('authorization')[0];
    if (!this.validateToken(token)) {
      throw new Error('Unauthorized');
    }

    // Call parent implementation
    return super._handleRequest(methodName, request, metadata);
  }

  validateToken(token) {
    // Your authentication logic
    return true;
  }
}

module.exports = CustomGrpcServer;
```

## Protocol Buffer Type Mapping

CDS types are automatically mapped to Protocol Buffer types:

| CDS Type | Proto Type |
|----------|------------|
| `String` | `string` |
| `Integer` | `int32` |
| `Integer64` | `int64` |
| `Double` | `double` |
| `Decimal` | `double` |
| `Boolean` | `bool` |
| `Date` | `string` |
| `Time` | `string` |
| `DateTime` | `google.protobuf.Timestamp` |
| `Timestamp` | `google.protobuf.Timestamp` |
| `UUID` | `string` |
| `Binary` | `bytes` |

## Error Handling

The plugin maps errors to appropriate gRPC status codes:

```javascript
// In your service handler
this.on('getBook', async (req) => {
  const book = await SELECT.one.from(Books).where({ ID: req.data.ID });

  if (!book) {
    // Will be converted to grpc.status.NOT_FOUND
    req.error(404, 'Book not found');
  }

  return book;
});
```

Error mapping:
- 400 → `INVALID_ARGUMENT`
- 401 → `UNAUTHENTICATED`
- 403 → `PERMISSION_DENIED`
- 404 → `NOT_FOUND`
- Other → `UNKNOWN`

## Examples

See the `example-grpc/` directory for complete working examples:

- **Server Example**: Exposing a bookshop service via gRPC
- **Client Example**: Consuming an external product catalog service
- **Streaming Example**: Real-time data streaming

## Testing

You can test your gRPC services using tools like:

### grpcurl

```bash
# List services
grpcurl -plaintext localhost:50051 list

# Call a method
grpcurl -plaintext -d '{"id": "123"}' \
  localhost:50051 cap.services.CatalogService/ReadBooks
```

### BloomRPC / Postman

Import your generated `.proto` files from the `proto/` directory.

## Performance Considerations

- **Connection Pooling**: Clients automatically pool connections
- **Streaming**: Use streaming for large datasets to reduce memory usage
- **Retries**: Configure retry attempts and backoff for resilient communication
- **Timeouts**: Set appropriate timeouts based on your use case

## Troubleshooting

### Proto files not generated

Ensure `autoGenerate` is set to `true` and the `protoPath` directory exists:

```bash
mkdir -p proto
```

### Connection refused

Check that:
1. The gRPC server is running
2. The port is correct and not blocked by firewall
3. The host address is reachable

### SSL/TLS errors

Verify your certificate paths and ensure certificates are valid:

```bash
openssl verify -CAfile ca.pem server-cert.pem
```

## Contributing

Contributions are welcome! Please feel free to submit issues or pull requests.

## License

Apache-2.0

## Related Resources

- [SAP Cloud Application Programming Model](https://cap.cloud.sap/)
- [gRPC Documentation](https://grpc.io/docs/)
- [Protocol Buffers](https://developers.google.com/protocol-buffers)
- [@grpc/grpc-js](https://www.npmjs.com/package/@grpc/grpc-js)

## Support

For issues and questions:
- GitHub Issues: [Create an issue](#)
- SAP Community: [CAP Topic Page](https://community.sap.com/topics/cloud-application-programming)
