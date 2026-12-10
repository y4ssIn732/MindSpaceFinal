import { defineConfig } from "eslint/config";
import css from "@eslint/css";
import js from "@eslint/js";
import html from "@html-eslint/eslint-plugin";
import globals from "globals";

export default defineConfig([
    {
        ignores: [
            "node_modules/**"
        ]
    },
    {
        files: ["**/*.js"],
        plugins: {
            js
        },
        extends: ["js/recommended"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "script",
            globals: {
                ...globals.browser,
                gsap: "readonly"
            }
        },
        rules: {
            "no-unused-vars": ["warn", {
                "argsIgnorePattern": "^_",
                "caughtErrors": "none"
            }],
            "no-undef": "warn",
            "eqeqeq": ["warn", "always", {
                "null": "ignore"
            }],
            "no-constant-condition": "warn",
            "no-debugger": "warn",
            "no-self-assign": "warn",
            "no-unreachable": "warn",
            "no-useless-assignment": "warn",
            "no-useless-catch": "warn",
            "no-var": "warn",
            "prefer-const": "warn",
            "valid-typeof": "warn"
        }
    },
    {
        files: ["eslint.config.js"],
        languageOptions: {
            sourceType: "module",
            globals: {
                ...globals.node
            }
        }
    },
    {
        files: ["**/*.html"],
        plugins: {
            html
        },
        extends: ["html/recommended"],
        language: "html/html",
        rules: {
            "html/attrs-newline": "off",
            "html/element-newline": "off",
            "html/indent": "off"
        }
    },
    {
        files: ["**/*.css"],
        plugins: {
            css
        },
        extends: ["css/recommended"],
        language: "css/css",
        rules: {
            "css/font-family-fallbacks": "warn",
            "css/no-important": "warn",
            "css/no-invalid-properties": "warn",
            "css/use-baseline": "warn"
        }
    }
]);
