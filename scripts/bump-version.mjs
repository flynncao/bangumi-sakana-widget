#!/usr/bin/env node

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const ROOT_DIR = join(__dirname, '..')
const USERSCRIPT_PATH = join(ROOT_DIR, 'index.user.js')
const PACKAGE_JSON_PATH = join(ROOT_DIR, 'package.json')

const USERSCRIPT_VERSION_RE = /^(\/\/\s*@version\s+)(\d+\.\d+\.\d+)\s*$/m
const MODAL_VERSION_RE = /^( {2}const VERSION = 'v)(\d+\.\d+\.\d+)(')$/m

function parseBumpType(argv) {
  if (argv.includes('--major')) return 'major'
  if (argv.includes('--minor')) return 'minor'
  return 'patch'
}

function computeNextVersion(version, bumpType) {
  const parts = version.split('.').map((part) => Number.parseInt(part, 10))
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0)) {
    throw new Error(`Invalid semantic version: ${version}`)
  }

  const [major, minor, patch] = parts
  if (bumpType === 'major') return `${major + 1}.0.0`
  if (bumpType === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

function main() {
  const argv = process.argv.slice(2)
  const isDryRun = argv.includes('--dry-run')
  const bumpType = parseBumpType(argv)

  try {
    const userscript = readFileSync(USERSCRIPT_PATH, 'utf-8')
    const headerMatch = userscript.match(USERSCRIPT_VERSION_RE)
    if (!headerMatch) {
      throw new Error('Could not find // @version X.Y.Z header in index.user.js')
    }
    if (!MODAL_VERSION_RE.test(userscript)) {
      throw new Error("Could not find const VERSION = 'vX.Y.Z' constant in index.user.js")
    }

    const oldVersion = headerMatch[2]
    const newVersion = computeNextVersion(oldVersion, bumpType)
    const commitMessage = `chore(release): bump version to ${newVersion}`
    const tagName = `v${newVersion}`

    if (isDryRun) {
      console.log(
        `[dry-run] Would bump (${bumpType}): ${oldVersion} -> ${newVersion} (no files modified)`,
      )
      console.log(`  - index.user.js: @version ${newVersion} & VERSION = '${tagName}'`)
      console.log(`  - package.json: "version": "${newVersion}"`)
      console.log(
        `  - verify & release: npm run build && npm test && git commit -m "${commitMessage}" && git tag ${tagName} && git push && git push origin ${tagName}`,
      )
      return
    }

    const nextUserscript = userscript
      .replace(USERSCRIPT_VERSION_RE, `$1${newVersion}`)
      .replace(MODAL_VERSION_RE, `$1${newVersion}$3`)

    const pkg = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf-8'))
    pkg.version = newVersion
    const nextPackageJson = `${JSON.stringify(pkg, null, 2)}\n`

    writeFileSync(USERSCRIPT_PATH, nextUserscript, 'utf-8')
    writeFileSync(PACKAGE_JSON_PATH, nextPackageJson, 'utf-8')
    console.log(`✓ Updated version (${bumpType}): ${oldVersion} -> ${newVersion}`)

    execFileSync('npm', ['run', 'build'], { cwd: ROOT_DIR, stdio: 'inherit' })
    execFileSync('npm', ['test'], { cwd: ROOT_DIR, stdio: 'inherit' })
    console.log('✓ Build and tests passed')

    execFileSync('git', ['add', 'index.user.js', 'package.json'], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    })
    execFileSync('git', ['commit', '-m', commitMessage], { cwd: ROOT_DIR, stdio: 'inherit' })
    console.log(`✓ Committed: ${commitMessage}`)

    execFileSync('git', ['tag', tagName], { cwd: ROOT_DIR, stdio: 'inherit' })
    console.log(`✓ Created tag: ${tagName}`)

    execFileSync('git', ['push'], { cwd: ROOT_DIR, stdio: 'inherit' })
    execFileSync('git', ['push', 'origin', tagName], { cwd: ROOT_DIR, stdio: 'inherit' })
    console.log(`✓ Pushed commit and tag ${tagName} to origin`)
  } catch (error) {
    console.error(`✗ Failed to bump version: ${error.message}`)
    process.exit(1)
  }
}

main()
