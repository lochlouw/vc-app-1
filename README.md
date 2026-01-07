# @cap-js/sqlitecloud

CDS plugin providing [SQLite Cloud](https://sqlitecloud.io) database support for SAP Cloud Application Programming Model (CAP).

## Overview

This plugin enables CAP applications to use SQLite Cloud as their database, providing a fully managed, cloud-native SQLite database with built-in replication, scalability, and high availability.

## Features

- Full CAP integration with SQLite Cloud
- Connection pooling
- Transaction support
- Automatic schema deployment from CDS models
- Compatible with standard CDS database operations
- SQLite dialect support

## Installation

```bash
npm install @cap-js/sqlitecloud @sqlitecloud/drivers
```

Note: This plugin requires `@sap/cds` version 8 or higher.

## Configuration

### Basic Configuration

Add SQLite Cloud configuration to your `package.json`:

```json
{
  "cds": {
    "requires": {
      "db": {
        "kind": "sqlitecloud",
        "credentials": {
          "url": "sqlitecloud://user:password@host.sqlitecloud.io:8860/database.db"
        }
      }
    }
  }
}
```

### Alternative Configuration

You can also specify credentials separately:

```json
{
  "cds": {
    "requires": {
      "db": {
        "kind": "sqlitecloud",
        "credentials": {
          "host": "your-host.sqlitecloud.io",
          "port": 8860,
          "username": "your-username",
          "password": "your-password",
          "database": "your-database.db",
          "ssl": true,
          "timeout": 5000
        }
      }
    }
  }
}
```

### Environment Variables

For production deployments, use environment variables:

```bash
export CDS_DB_KIND=sqlitecloud
export CDS_DB_CREDENTIALS_URL=sqlitecloud://user:password@host.sqlitecloud.io:8860/database.db
```

Or with separate credentials:

```bash
export CDS_DB_KIND=sqlitecloud
export CDS_DB_CREDENTIALS_HOST=your-host.sqlitecloud.io
export CDS_DB_CREDENTIALS_PORT=8860
export CDS_DB_CREDENTIALS_USERNAME=your-username
export CDS_DB_CREDENTIALS_PASSWORD=your-password
export CDS_DB_CREDENTIALS_DATABASE=your-database.db
```

## Usage

### 1. Define Your Data Model

Create a CDS schema file (e.g., `db/schema.cds`):

```cds
namespace my.bookshop;

entity Books {
  key ID : Integer;
  title  : String;
  author : String;
  stock  : Integer;
}

entity Orders {
  key ID : Integer;
  book   : Association to Books;
  quantity : Integer;
}
```

### 2. Deploy Your Schema

```bash
cds deploy
```

This will create the necessary tables in your SQLite Cloud database based on your CDS model.

### 3. Implement Services

Create a service definition (e.g., `srv/cat-service.cds`):

```cds
using my.bookshop from '../db/schema';

service CatalogService {
  entity Books as projection on bookshop.Books;
  entity Orders as projection on bookshop.Orders;
}
```

### 4. Run Your Application

```bash
cds serve
```

Your CAP application is now running with SQLite Cloud as the database!

## API

The plugin implements the standard CDS `DatabaseService` interface with the following methods:

### `run(sql, values)`

Execute a SQL statement:

```javascript
await db.run('INSERT INTO Books (ID, title, author) VALUES (?, ?, ?)', [1, 'Book Title', 'Author Name'])
```

### `all(sql, values)`

Execute a query and return all results:

```javascript
const books = await db.all('SELECT * FROM Books WHERE author = ?', ['Author Name'])
```

### `get(sql, values)`

Execute a query and return the first result:

```javascript
const book = await db.get('SELECT * FROM Books WHERE ID = ?', [1])
```

### `tx(callback)`

Execute operations in a transaction:

```javascript
await db.tx(async (tx) => {
  await tx.run('INSERT INTO Books ...')
  await tx.run('UPDATE Orders ...')
  // Automatically commits on success, rolls back on error
})
```

## Connection Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `url` | string | - | Full connection URL (alternative to separate credentials) |
| `host` | string | - | SQLite Cloud host |
| `port` | number | 8860 | SQLite Cloud port |
| `username` | string | - | Database username |
| `password` | string | - | Database password |
| `database` | string | chinook.db | Database name |
| `ssl` | boolean | true | Use SSL/TLS connection |
| `timeout` | number | - | Connection timeout in milliseconds |

## SQLite Cloud Setup

1. Sign up for a SQLite Cloud account at [sqlitecloud.io](https://sqlitecloud.io)
2. Create a new database
3. Note your connection credentials (host, username, password)
4. Use these credentials in your CAP application configuration

## Examples

### Basic CRUD Operations

```javascript
const cds = require('@sap/cds')

// In your service implementation
module.exports = class CatalogService extends cds.ApplicationService {
  async init() {
    const { Books } = this.entities

    // Create
    this.on('CREATE', Books, async (req) => {
      const { ID, title, author } = req.data
      return await INSERT.into(Books).entries({ ID, title, author })
    })

    // Read
    this.on('READ', Books, async (req) => {
      return await SELECT.from(Books)
    })

    // Update
    this.on('UPDATE', Books, async (req) => {
      return await UPDATE(Books).set(req.data).where({ ID: req.data.ID })
    })

    // Delete
    this.on('DELETE', Books, async (req) => {
      return await DELETE.from(Books).where({ ID: req.data.ID })
    })

    await super.init()
  }
}
```

## Troubleshooting

### Connection Issues

If you're experiencing connection problems:

1. Verify your credentials are correct
2. Ensure your SQLite Cloud host is accessible
3. Check firewall settings
4. Verify SSL/TLS settings match your server configuration

### Schema Deployment

If schema deployment fails:

```bash
# Manually deploy with verbose output
cds deploy --to sqlitecloud --log-level debug
```

## Compatibility

- Node.js >= 18
- @sap/cds >= 8.0.0
- @sqlitecloud/drivers >= 2.0.0

## Resources

- [SQLite Cloud Documentation](https://docs.sqlitecloud.io/)
- [SAP CAP Documentation](https://cap.cloud.sap/docs/)
- [CDS Plugin Packages](https://cap.cloud.sap/docs/node.js/cds-plugins)
- [@sqlitecloud/drivers NPM Package](https://www.npmjs.com/package/@sqlitecloud/drivers)
- [SQLite Cloud JavaScript SDK](https://sqlitecloud.github.io/sqlitecloud-js/)

## License

Apache-2.0

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.

## Support

For issues related to:
- This plugin: Open an issue in this repository
- SQLite Cloud: Visit [SQLite Cloud Support](https://sqlitecloud.io/support)
- SAP CAP: Visit [CAP Community](https://community.sap.com/topics/cloud-application-programming)
