import rulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**'],
  },
  rulesPlugin.configs['flat/recommended'],
];
