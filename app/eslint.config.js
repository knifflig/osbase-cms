import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	{ ignores: ['dist', 'node_modules'] },
	js.configs.recommended,
	...tseslint.configs.strict,
	reactHooks.configs.flat.recommended,
	{
		languageOptions: { globals: { ...globals.browser } },
		rules: {
			'no-console': 'error',
			// direct imports only: barrel files would pull unused components into the build
			'no-restricted-imports': ['error', { patterns: [{ group: ['@/components/ui', '@/components/ui/index'], message: 'Import the component file itself.' }] }],
		},
	},
);
