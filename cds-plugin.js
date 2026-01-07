const cds = require('@sap/cds')

/**
 * CDS Plugin for SQLite Cloud
 * Automatically configures SQLite Cloud as a database service for CAP applications
 */
cds.on('bootstrap', async (app) => {
  // Register SQLite Cloud database service
  const { 'sqlitecloud-kind': sqlitecloud } = cds.env.requires

  if (sqlitecloud) {
    // Set the default implementation for sqlitecloud kind
    cds.env.requires.db = cds.env.requires.db || {}

    // If primary database is configured as sqlitecloud, apply the service
    if (cds.env.requires.db.kind === 'sqlitecloud') {
      cds.env.requires.db.impl = require('./lib/SQLiteCloudService')
    }
  }
})

/**
 * Register SQLite Cloud service factory
 */
cds.on('served', () => {
  const db = cds.db
  if (db?.constructor?.name === 'SQLiteCloudService') {
    console.log('[cds] - SQLite Cloud database service initialized')
  }
})

module.exports = cds
