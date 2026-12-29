import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';

export default [
  {ignores:['dist/**','node_modules/**','public/**','supabase/.temp/**','docs/03-design/vendor/*.min.js','website/js/vendor/*.min.js']},
  js.configs.recommended,
  {
    files:['**/*.{js,mjs,jsx}'],
    languageOptions:{
      ecmaVersion:'latest',
      sourceType:'module',
      parserOptions:{ecmaFeatures:{jsx:true}},
      globals:{...globals.node,...globals.browser},
    },
    plugins:{react},
    rules:{
      'react/jsx-uses-vars':'error',
      'no-unused-vars':['error',{args:'none',caughtErrors:'none',varsIgnorePattern:'^_'}],
      'no-empty':'off',
    },
  },
];
