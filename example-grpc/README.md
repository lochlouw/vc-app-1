# gRPC Example Application

This example demonstrates how to use the @cap-js/grpc plugin to expose a CAP service via gRPC.

## Features Demonstrated

- Automatic proto file generation from CDS models
- CRUD operations via gRPC
- Custom actions (submitOrder)
- Custom functions (getBooksByAuthor, calculateDiscount)

## Setup

1. Install dependencies:
```bash
npm install
```

2. Start the application:
```bash
npm run watch
```

This will:
- Start the CAP HTTP server (default port 4004)
- Generate proto files in `./proto/`
- Start the gRPC server on port 50051

## Testing the gRPC Service

### Using grpcurl

First, install grpcurl if you haven't already:
```bash
# macOS
brew install grpcurl

# Linux
wget https://github.com/fullstorydev/grpcurl/releases/download/v1.8.9/grpcurl_1.8.9_linux_x86_64.tar.gz
tar -xvf grpcurl_1.8.9_linux_x86_64.tar.gz
sudo mv grpcurl /usr/local/bin/
```

List available services:
```bash
grpcurl -plaintext localhost:50051 list
```

List methods in a service:
```bash
grpcurl -plaintext localhost:50051 list bookshop.services.CatalogService
```

Create a book:
```bash
grpcurl -plaintext -d '{
  "ID": "f5i3g2e1-9j7h-8g6f-e5i4-3h2g1f0e9d8c",
  "title": "Domain-Driven Design",
  "author": "Eric Evans",
  "price": 59.99,
  "stock": 20,
  "isbn": "978-0321125217"
}' localhost:50051 bookshop.services.CatalogService/CreateBooks
```

Read a book:
```bash
grpcurl -plaintext -d '{
  "id": "b1e9c8a7-5f3d-4c2b-a1e0-9d8c7b6a5f4e"
}' localhost:50051 bookshop.services.CatalogService/ReadBooks
```

Submit an order:
```bash
grpcurl -plaintext -d '{
  "bookID": "b1e9c8a7-5f3d-4c2b-a1e0-9d8c7b6a5f4e",
  "quantity": 2
}' localhost:50051 bookshop.services.CatalogService/SubmitOrder
```

### Using Node.js Client

See `client-example.js` for a complete example of calling the gRPC service from Node.js.

## Generated Proto Files

After starting the application, check the `./proto/` directory for generated `.proto` files.

Example generated proto structure:
```protobuf
syntax = "proto3";

package bookshop.services;

message Books {
  string ID = 1;
  string title = 2;
  string author = 3;
  double price = 4;
  int32 stock = 5;
  string isbn = 6;
}

service CatalogService {
  rpc CreateBooks(Books) returns (Books);
  rpc ReadBooks(ReadRequest) returns (Books);
  rpc UpdateBooks(Books) returns (Books);
  rpc DeleteBooks(DeleteRequest) returns (google.protobuf.Empty);
  rpc ListBooks(ListRequest) returns (BooksList);
  rpc SubmitOrder(SubmitOrderRequest) returns (SubmitOrderResponse);
}
```

## Next Steps

- Try modifying the CDS schema and see the proto files regenerate
- Implement custom handlers for the gRPC methods
- Add authentication and authorization
- Configure TLS/SSL for secure communication
- Create a client application that consumes this gRPC service
