import type { Config } from 'jest'

const config: Config = {
	preset: 'ts-jest',
	testEnvironment: 'jsdom',
	setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
	moduleNameMapper: {
		'\.(css|less|sass|scss)$': 'identity-obj-proxy'
	},
	transform: {
		'^.+\\.(ts|tsx)$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json', isolatedModules: true, diagnostics: false, useESM: false }]
	},
	globals: {
		'ts-jest': {
			isolatedModules: true,
			tsconfig: '<rootDir>/tsconfig.json'
		}
	}
}

export default config


