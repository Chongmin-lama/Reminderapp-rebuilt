const {
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
  parsePositiveInteger,
} = require("./user.validator");
const { validateObjectId } = require("./task.validator");

const ROLES = new Set(["admin", "primary", "secondary"]);
const STATUSES = new Set([
  "active",
  "inactive",
  "login_disabled",
  "suspended",
  "deletion_requested",
  "deleted",
]);

// Statuses an admin may SET. "deleted" is excluded: deletion runs through the
// retention-aware delete flow, not a status flip that would orphan data.
const SETTABLE_STATUSES = new Set(["active", "login_disabled", "suspended"]);

function validateListUsersQuery(query) {
  const errors = {};

  const filters = {
    limit: parsePositiveInteger(
      query.limit,
      25,
      { min: 1, max: 100, field: "limit" },
      errors,
    ),
    offset: parsePositiveInteger(
      query.offset,
      0,
      { min: 0, max: 100000, field: "offset" },
      errors,
    ),
  };

  if (query.role !== undefined) {
    if (!ROLES.has(query.role))
      addError(errors, "role", "Choose admin, primary or secondary.");
    else filters.role = query.role;
  }

  if (query.status !== undefined) {
    if (!STATUSES.has(query.status))
      addError(errors, "status", "Choose a valid account status.");
    else filters.status = query.status;
  }

  if (query.search !== undefined) {
    if (typeof query.search !== "string" || query.search.length > 100) {
      addError(errors, "search", "Use 100 characters or fewer.");
    } else if (query.search.trim()) {
      filters.search = query.search.trim();
    }
  }

  throwIfErrors(errors);
  return filters;
}

function validateStatusChange(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["status"]), errors);

  if (!SETTABLE_STATUSES.has(body.status)) {
    addError(errors, "status", "Choose active, login_disabled or suspended.");
  }

  throwIfErrors(errors);
  return { status: body.status };
}

function validateAuditQuery(query) {
  const errors = {};

  const filters = {
    limit: parsePositiveInteger(
      query.limit,
      50,
      { min: 1, max: 200, field: "limit" },
      errors,
    ),
    offset: parsePositiveInteger(
      query.offset,
      0,
      { min: 0, max: 100000, field: "offset" },
      errors,
    ),
    actorUserId: validateObjectId(query.actorUserId, "actorUserId", errors, {
      required: false,
    }),
  };

  if (query.result !== undefined) {
    if (!["success", "denied", "failed"].includes(query.result)) {
      addError(errors, "result", "Choose success, denied or failed.");
    } else {
      filters.result = query.result;
    }
  }

  if (query.action !== undefined) {
    if (
      typeof query.action !== "string" ||
      !/^[a-z_.]{1,60}$/.test(query.action)
    ) {
      addError(
        errors,
        "action",
        "Use a valid action prefix, for example auth. or task.",
      );
    } else {
      filters.action = query.action;
    }
  }

  if (query.fromDate !== undefined) {
    const parsed = new Date(query.fromDate);
    if (Number.isNaN(parsed.getTime())) {
      addError(errors, "fromDate", "Send a valid date.");
    } else {
      filters.fromDate = parsed;
    }
  }

  throwIfErrors(errors);
  return filters;
}

module.exports = {
  validateListUsersQuery,
  validateStatusChange,
  validateAuditQuery,
  SETTABLE_STATUSES,
};
