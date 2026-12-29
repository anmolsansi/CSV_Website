# Contributing to JobGrid

Thank you for your interest in improving JobGrid. Contributions to code, tests, documentation, accessibility and bug reports are welcome.

## Getting started

Follow the README Quick Start using Docker Compose, or run the FastAPI backend with Python 3.12 and the React/Vite frontend locally. Use the documented local test login only in development.

## Reporting issues

Search existing [issues](https://github.com/anmolsansi/CSV_Website/issues) first. Include reproduction steps, expected and actual behavior, environment details and sanitized logs where useful. Discuss substantial features or architectural changes in an issue before implementing them.

## Development workflow

1. Fork the repository or create a feature branch from `main` if you have write access.
2. Keep changes focused and follow existing project conventions.
3. Add or update tests and documentation for changed behavior.
4. Run relevant checks locally.
5. Open a pull request against `main`, linking the issue and describing the change, verification and known limitations.

## Verification

Run `pytest tests/` from `backend`, `npm ci` and `npm run build` from `frontend`, and the documented API smoke test when relevant.

## Project-specific considerations

CSV validation, per-user deduplication, application tracking, accessibility, and privacy. Use synthetic job listings and never include real applicant data.

## Security and privacy

Never commit credentials, tokens, private environment files or personal data. Report suspected vulnerabilities privately through GitHub private vulnerability reporting if enabled; otherwise request a private reporting channel without disclosing exploit details publicly.

## Review and conduct

Be respectful and constructive. Respond to review feedback and keep pull requests small enough to review. Maintainers may request changes or decline proposals that do not fit the project.

## Licensing

By submitting a contribution, you agree to license your contribution under the project's [MIT License](LICENSE) and confirm that you have the right to submit it. Third-party material remains subject to its applicable licenses.
