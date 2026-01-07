/**
 * Example gRPC Client for testing the CatalogService
 *
 * This script demonstrates how to call the gRPC service from a Node.js client.
 */

const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const path = require('path');

// Load the proto file
const PROTO_PATH = path.join(__dirname, 'proto', 'CatalogService.proto');

const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true
});

const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const catalogService = protoDescriptor.bookshop.services.CatalogService;

// Create client
const client = new catalogService(
  'localhost:50051',
  grpc.credentials.createInsecure()
);

// Example: List all books
async function listBooks() {
  return new Promise((resolve, reject) => {
    client.ListBooks({ limit: 10, offset: 0 }, (error, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    });
  });
}

// Example: Read a specific book
async function readBook(bookId) {
  return new Promise((resolve, reject) => {
    client.ReadBooks({ id: bookId }, (error, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    });
  });
}

// Example: Create a new book
async function createBook(bookData) {
  return new Promise((resolve, reject) => {
    client.CreateBooks(bookData, (error, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    });
  });
}

// Example: Submit an order
async function submitOrder(bookID, quantity) {
  return new Promise((resolve, reject) => {
    client.SubmitOrder({ bookID, quantity }, (error, response) => {
      if (error) {
        reject(error);
      } else {
        resolve(response);
      }
    });
  });
}

// Run examples
async function runExamples() {
  try {
    console.log('=== gRPC Client Examples ===\n');

    // 1. List books
    console.log('1. Listing all books...');
    const books = await listBooks();
    console.log('Books:', JSON.stringify(books, null, 2));
    console.log('');

    // 2. Read a specific book
    console.log('2. Reading a specific book...');
    const book = await readBook('b1e9c8a7-5f3d-4c2b-a1e0-9d8c7b6a5f4e');
    console.log('Book:', JSON.stringify(book, null, 2));
    console.log('');

    // 3. Create a new book
    console.log('3. Creating a new book...');
    const newBook = await createBook({
      ID: 'f5i3g2e1-9j7h-8g6f-e5i4-3h2g1f0e9d8c',
      title: 'Building Microservices',
      author: 'Sam Newman',
      price: 52.99,
      stock: 25,
      isbn: '978-1492034025'
    });
    console.log('Created book:', JSON.stringify(newBook, null, 2));
    console.log('');

    // 4. Submit an order
    console.log('4. Submitting an order...');
    const order = await submitOrder('b1e9c8a7-5f3d-4c2b-a1e0-9d8c7b6a5f4e', 2);
    console.log('Order result:', JSON.stringify(order, null, 2));
    console.log('');

    console.log('=== All examples completed successfully! ===');
  } catch (error) {
    console.error('Error running examples:', error);
  }
}

// Run if executed directly
if (require.main === module) {
  runExamples().then(() => {
    process.exit(0);
  }).catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

module.exports = {
  listBooks,
  readBook,
  createBook,
  submitOrder
};
