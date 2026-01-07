const cds = require('@sap/cds')
const { Database } = require('@sqlitecloud/drivers')

/**
 * SQLite Cloud Database Service for CAP
 * Extends CDS DatabaseService to provide SQLite Cloud connectivity
 */
class SQLiteCloudService extends cds.DatabaseService {
  /**
   * Initialize the SQLite Cloud service
   */
  async init() {
    // Get configuration from cds.env
    this.options = {
      ...this.options,
      credentials: this.options.credentials || {}
    }

    await super.init()

    // Set the database kind
    this.kind = 'sqlitecloud'
  }

  /**
   * Acquire a database connection
   * @returns {Promise<Database>} SQLite Cloud database connection
   */
  async acquire() {
    const existing = this.pool.find(c => !c._inUse)
    if (existing) {
      existing._inUse = true
      return existing
    }

    const credentials = this.options.credentials

    // Build connection string
    let connectionString
    if (credentials.url) {
      connectionString = credentials.url
    } else if (credentials.host) {
      const protocol = credentials.ssl !== false ? 'sqlitecloud' : 'sqlitecloud'
      const port = credentials.port || 8860
      const database = credentials.database || 'chinook.db'
      const username = credentials.username || credentials.user
      const password = credentials.password

      if (username && password) {
        connectionString = `${protocol}://${username}:${password}@${credentials.host}:${port}/${database}`
      } else {
        connectionString = `${protocol}://${credentials.host}:${port}/${database}`
      }
    } else {
      throw new Error('SQLite Cloud credentials must include either a url or host')
    }

    // Create new connection
    const db = new Database(connectionString)

    // Configure connection options
    if (credentials.timeout) {
      await db.run(`PRAGMA busy_timeout = ${credentials.timeout}`)
    }

    db._inUse = true

    // Initialize pool if not exists
    if (!this.pool) {
      this.pool = []
    }

    this.pool.push(db)

    return db
  }

  /**
   * Release a database connection back to the pool
   * @param {Database} connection - Connection to release
   */
  async release(connection) {
    if (connection) {
      connection._inUse = false
    }
  }

  /**
   * Disconnect all connections
   */
  async disconnect() {
    if (this.pool) {
      for (const connection of this.pool) {
        try {
          await connection.close()
        } catch (err) {
          console.error('Error closing SQLite Cloud connection:', err)
        }
      }
      this.pool = []
    }
  }

  /**
   * Execute a SQL statement
   * @param {string} sql - SQL statement to execute
   * @param {Array} values - Parameter values
   * @returns {Promise<Object>} Query result
   */
  async run(sql, values = []) {
    const db = await this.acquire()

    try {
      // Prepare statement with parameters
      const stmt = await db.prepare(sql)

      if (values && values.length > 0) {
        await stmt.bind(values)
      }

      const result = await stmt.run()
      await stmt.finalize()

      return result
    } finally {
      await this.release(db)
    }
  }

  /**
   * Execute a SQL query and return all results
   * @param {string} sql - SQL query to execute
   * @param {Array} values - Parameter values
   * @returns {Promise<Array>} Query results
   */
  async all(sql, values = []) {
    const db = await this.acquire()

    try {
      const stmt = await db.prepare(sql)

      if (values && values.length > 0) {
        await stmt.bind(values)
      }

      const rows = await stmt.all()
      await stmt.finalize()

      return rows
    } finally {
      await this.release(db)
    }
  }

  /**
   * Execute a SQL query and return first result
   * @param {string} sql - SQL query to execute
   * @param {Array} values - Parameter values
   * @returns {Promise<Object|undefined>} First row or undefined
   */
  async get(sql, values = []) {
    const db = await this.acquire()

    try {
      const stmt = await db.prepare(sql)

      if (values && values.length > 0) {
        await stmt.bind(values)
      }

      const row = await stmt.get()
      await stmt.finalize()

      return row
    } finally {
      await this.release(db)
    }
  }

  /**
   * Execute multiple SQL statements in a transaction
   * @param {Function} callback - Function containing transaction logic
   * @returns {Promise<any>} Transaction result
   */
  async tx(callback) {
    const db = await this.acquire()

    try {
      await db.run('BEGIN TRANSACTION')

      const txService = Object.create(this)
      txService.dbc = db

      const result = await callback(txService)

      await db.run('COMMIT')

      return result
    } catch (err) {
      await db.run('ROLLBACK')
      throw err
    } finally {
      await this.release(db)
    }
  }

  /**
   * Deploy database schema from CDS model
   * @param {Object} model - CDS model
   * @returns {Promise<void>}
   */
  async deploy(model) {
    const statements = cds.compile.to.sql(model, {
      dialect: 'sqlite',
      names: 'plain'
    })

    for (const stmt of statements) {
      if (stmt) {
        await this.run(stmt)
      }
    }
  }
}

module.exports = SQLiteCloudService
