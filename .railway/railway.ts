import { defineRailway, github, project, service } from "railway/iac";

/**
 * Carryoo Standalone Admin Portal — Railway Infrastructure as Code (IaC)
 *
 * Defines the 7th staging service (carryoo-admin) cleanly separated in its
 * own repository/project or partial without overlapping backend resources.
 *
 * SAFETY GUARD:
 * - Explicitly restricted to ctx.environment === "staging" so it cannot be
 *   applied accidentally to production.
 * - Build-time VITE_API_BASE_URL and VITE_SENTRY_DSN remain managed in Railway
 *   staging environment variables.
 * - Legacy carryoo-admin/railway.toml remains preserved until cutover is approved.
 */
export default defineRailway((ctx) => {
  if (ctx.environment !== "staging") {
    throw new Error(
      `Refusing to evaluate staging Admin IaC against environment "${ctx.environment}". Link to staging first.`
    );
  }

  const adminPortal = service("carryoo-admin", {
    source: github("rudrajoshi072004-coder/carryoo-admin", {
      rootDirectory: "/",
    }),
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile",
    },
    healthcheck: "/health",
    healthcheckTimeout: 120,
    replicas: 1,
    deploy: {
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    env: {
      VITE_SENTRY_ENVIRONMENT: "staging",
    },
  });

  return project("carryoo-admin-staging", {
    environments: ["staging"],
    resources: [adminPortal],
    variables: {
      managed: true,
      ignore: [
        "RAILWAY_*",
        "VITE_API_BASE_URL",
        "VITE_SENTRY_DSN",
      ],
    },
  });
});
