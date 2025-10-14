import '@testing-library/jest-dom'
import 'whatwg-fetch'
// Headless UI animations polyfill for jsdom
try {
  // Lazy import to avoid failing if package not installed; headlessui already polyfills but logs warnings
  const { mockAnimationsApi } = require('jsdom-testing-mocks')
  if (typeof mockAnimationsApi === 'function') {
    mockAnimationsApi()
  }
} catch {}

// Mock __DEV__ for tests
;(global as any).__DEV__ = false



