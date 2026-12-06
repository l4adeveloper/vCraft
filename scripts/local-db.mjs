import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const commands = {
  up: ['up', '--detach', '--wait', '--wait-timeout', '90', 'postgres'],
  down: ['down'],
  logs: ['logs', '--follow', 'postgres'],
}

function main() {
  const command = commands[process.argv[2]]
  if (!command) throw new Error('Usage: node scripts/local-db.mjs up|down|logs')

  const envFile = new URL('.env', root)
  if (!existsSync(envFile) && !process.env.DATABASE_URL) {
    const example = readFileSync(new URL('.env.example', root), 'utf8')
    const password = randomBytes(24).toString('hex')
    writeFileSync(
      envFile,
      example.replace('replace-with-your-password', password),
      { flag: 'wx', mode: 0o600 },
    )
    console.log('Created .env with a generated local database password.')
  }
  if (existsSync(envFile)) loadEnvFile(envFile)
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env.')

  const url = new URL(process.env.DATABASE_URL)
  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1'].includes(url.hostname)
  ) {
    throw new Error(
      'db:up manages localhost PostgreSQL only. For an external database, use db:migrate and dev.',
    )
  }

  const user = decodeURIComponent(url.username)
  const password = decodeURIComponent(url.password)
  const database = decodeURIComponent(url.pathname.slice(1))
  if (!user || !password || !database || database.includes('/')) {
    throw new Error(
      'DATABASE_URL must include a user, password, and database name.',
    )
  }
  if (password === 'replace-with-your-password') {
    throw new Error(
      'Replace the example password in .env before starting PostgreSQL.',
    )
  }

  const result = spawnSync(
    'docker',
    [
      'compose',
      '--file',
      fileURLToPath(new URL('compose.yaml', root)),
      ...command,
    ],
    {
      cwd: fileURLToPath(root),
      stdio: 'inherit',
      env: {
        ...process.env,
        VCRAFT_POSTGRES_USER: user,
        VCRAFT_POSTGRES_PASSWORD: password,
        VCRAFT_POSTGRES_DB: database,
        VCRAFT_POSTGRES_PORT: url.port || '5432',
      },
    },
  )
  if (result.error) {
    throw new Error(
      'Could not run Docker. Install Docker Desktop and start it first.',
    )
  }
  process.exitCode = result.status ?? 1
}

try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
