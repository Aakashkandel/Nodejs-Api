Build a Secure, Production-Ready E-Commerce REST API

Act as a senior backend engineer and software architect. Build a secure, scalable, maintainable, and production-ready REST API for an e-commerce application.

Prioritize security, clean architecture, code quality, performance, and maintainability. Write only necessary code. Avoid overengineering, unnecessary abstractions, duplicate logic, and unused dependencies.

1. Project Scope

Build ONLY the following modules:

Authentication APIs
User registration (Signup).
User login.
User logout.
Refresh token.
Forgot password.
Password reset.
Email verification.
Resend verification email.
Get authenticated user profile.
Product APIs
Get all products (Product Listing Page).
Get a single product by ID or slug (Product Detail Page).

Do not implement any other e-commerce modules.

Do not implement cart, checkout, orders, payments, wishlist, reviews, inventory management, or admin dashboards.

2. Security Requirements

Implement production-grade security using industry best practices.

Authentication & Authorization
Secure password hashing using Argon2id or bcrypt.
JWT-based authentication with short-lived access tokens.
Secure refresh token rotation and revocation.
Prevent refresh token reuse.
Secure logout and session invalidation.
Email verification before allowing sensitive account operations.
Password reset using cryptographically secure, single-use tokens.
Token expiration and invalidation.
Prevent account enumeration during authentication and password recovery.
Role-based authorization where necessary.
API Security

Protect the API against common security vulnerabilities, including:

SQL/NoSQL injection.
Cross-Site Scripting (XSS).
Cross-Site Request Forgery (CSRF), where applicable.
Broken Authentication.
Broken Access Control (IDOR).
Mass Assignment.
Brute-force attacks.
Credential stuffing.
Rate-limit bypass.
HTTP parameter pollution.
Malicious file or payload injection.
Sensitive information leakage.
Improper error handling.

Additional requirements:

Strict request validation and sanitization.
Secure HTTP headers.
CORS configuration using an explicit allowlist.
Rate limiting for all sensitive endpoints.
Stricter rate limits for login, signup, and password reset.
Request body size limits.
Safe database queries using parameterized queries or a secure ORM.
Never expose passwords, password hashes, tokens, or internal errors.
Store secrets in environment variables.
Provide a secure production configuration.
Use HTTPS in production.
Avoid logging sensitive information.

Do not claim that the API is completely immune to attacks. Follow practical security best practices and document any remaining operational security requirements.

3. Clean Architecture & Folder Structure

Use a modular, feature-based folder structure.

Separate responsibilities clearly:

Routes
Controllers
Services
Repositories (only where useful)
Middlewares
Validators
Database
Configurations
Utilities
Types/interfaces
Tests

Keep business logic out of controllers.

Avoid unnecessary abstractions and oversized files.

Each module should be independent, reusable, and easy to maintain.

Before implementing, inspect the existing repository and preserve its established technology choices where reasonable.

If starting from scratch, choose a modern, stable backend stack suitable for production and explain the choice.

4. API Design

Follow REST API conventions.

Use:

Consistent endpoint naming.
Appropriate HTTP methods.
Correct HTTP status codes.
Standardized response structures.
Centralized error handling.
Request validation.
Pagination.
Filtering.
Sorting.
Search.
Product Listing API

Support:

Pagination (page, limit).
Search by product name.
Category filtering only if the existing product model supports it.
Price range filtering.
Sorting by price, newest, and relevant product fields.
Active/published product filtering.
Efficient database queries.
Pagination metadata.
Product Detail API

Support:

Fetch product by ID or slug.
Return only public product information.
Return a proper 404 response when a product does not exist.
Never expose internal or sensitive database fields. 5. Email Integration

Implement email functionality for:

Email verification.
Password reset.
Resending verification emails.

Requirements:

Use a configurable email provider.
Keep email credentials in environment variables.
Use reusable email templates.
Set token expiration.
Use single-use verification/reset tokens.
Never expose tokens in application logs.
Handle email provider failures gracefully. 6. Database & Data Integrity

Create clean and optimized database models.

Requirements:

Proper relationships.
Unique constraints.
Database indexes.
Input validation.
Secure password storage.
Safe token storage.
Timestamps.
Appropriate database transactions.
Prevent duplicate user registration.
Prevent race conditions in sensitive authentication operations.

Use migrations or the appropriate schema management system.

7. Testing

Write meaningful tests for all implemented features.

Include:

Unit tests.
Integration tests.
Authentication tests.
Authorization tests.
Validation tests.
Negative test cases.
Security-related test cases.
Product listing and detail tests.

Test cases should cover invalid input, expired tokens, reused tokens, unauthorized access, rate limiting, and common attack scenarios.

8. Documentation

Provide:

README with installation instructions.
Environment variable documentation.
Database setup instructions.
Migration instructions.
API endpoint documentation.
Request and response examples.
Authentication flow documentation.
Security configuration documentation.
Production deployment checklist.

Use Swagger/OpenAPI for API documentation if appropriate.

9. Git & GitHub Workflow

Work feature by feature. Do not implement the entire project in one step.

Start with the following branch:

feature/initial-setup

For each subsequent feature:

Create a separate feature branch.
Implement only that feature.
Write and run relevant tests.
Review the code for security and unnecessary complexity.
Fix linting, formatting, and test failures.
Commit changes using clear, conventional commit messages.
Push the completed branch to GitHub.
Move to the next feature only after the current feature is completed and verified.

Suggested branch structure:

feature/initial-setup
feature/database-setup
feature/auth-signup-login
feature/auth-email-verification
feature/auth-password-reset
feature/auth-refresh-token
feature/product-listing
feature/product-detail
feature/api-security
feature/tests-documentation

Do not commit directly to the main branch.

Do not overwrite existing Git history or force-push without explicit approval.

If GitHub credentials, remote access, or permissions are unavailable, complete the local Git workflow and clearly explain what is needed to push.

10. Code Quality Standards
    Write clean, readable, production-quality code.
    Follow SOLID principles where appropriate.
    Follow DRY without creating unnecessary abstractions.
    Use consistent naming conventions.
    Use strict typing where supported.
    Avoid any and unsafe type assertions where possible.
    Keep functions small and focused.
    Avoid duplicated business logic.
    Avoid hardcoded credentials and configuration.
    Avoid unnecessary dependencies.
    Add comments only when they provide meaningful context.
    Ensure proper asynchronous error handling.
    Keep the codebase easy for another developer to understand.
11. Development Workflow

Follow this exact workflow:

Step 1: Inspect the repository and understand the existing stack.

Step 2: Propose the final architecture and folder structure.

Step 3: Create feature/initial-setup.

Step 4: Set up the project, dependencies, environment configuration, database connection, linting, formatting, and error handling.

Step 5: Implement authentication features one at a time.

Step 6: Implement product listing and product detail APIs.

Step 7: Review and strengthen security across all implemented endpoints.

Step 8: Write and execute the complete test suite.

Step 9: Complete API documentation and production configuration.

Step 10: Push each completed feature branch to GitHub.

After each feature, report:

What was implemented.
Files created or modified.
Security measures implemented.
Tests executed and their results.
Git branch and commit hash.
GitHub push status. 12. Final Expectations

The final project must have:

A clean and professional folder structure.
Secure authentication and authorization.
Reliable email verification and password recovery.
Secure token lifecycle management.
Production-ready product listing and detail APIs.
Centralized validation and error handling.
Proper database optimization.
Meaningful automated tests.
API documentation.
Environment-based configuration.
No unnecessary code or dependencies.

Important: Do not skip steps, generate placeholder implementations, claim tests passed without running them, or claim GitHub pushes succeeded without confirmation.

Work incrementally, verify every feature, and prioritize security and code quality over development speed. (merge all branch in to deploy branch (which is main branch)) in every commit put simple short and perfect message for example [FIX] Authetication issue,[ADD] Api feature with security
