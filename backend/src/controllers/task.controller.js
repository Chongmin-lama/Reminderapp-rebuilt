const service = require("../services/task.service");
const env = require("../config/env");
const {
  validateCreateTask,
  validateUpdateTask,
  validateCompleteOccurrence,
  validateSnooze,
  validateListOccurrencesQuery,
} = require("../validators/task.validator");
const ApiError = require("../utils/api-error");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function createTask(req, res) {
  const input = validateCreateTask(req.body, env.defaultTimezone);
  const result = await service.createTask(input, req.auth, requestContext(req));
  res.status(201).json({ data: result });
}

async function getTask(req, res) {
  const result = await service.getTask(req.params.taskId, req.auth);
  res.json({ data: result });
}

async function updateTask(req, res) {
  const input = validateUpdateTask(req.body, env.defaultTimezone);
  const result = await service.updateTask(
    req.params.taskId,
    input,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

async function listTasks(req, res) {
  const filters = validateListOccurrencesQuery(req.query);
  const result = await service.listTasks(filters, req.auth);
  res.json({ data: result });
}

async function listOccurrences(req, res) {
  const filters = validateListOccurrencesQuery(req.query);
  const result = await service.listOccurrences(filters, req.auth);
  res.json({ data: result });
}

async function completeOccurrence(req, res) {
  const input = validateCompleteOccurrence(req.body);
  const result = await service.completeOccurrence(
    req.params.occurrenceId,
    input,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

async function snoozeOccurrence(req, res) {
  const input = validateSnooze(req.body);
  const result = await service.snoozeOccurrence(
    req.params.occurrenceId,
    input.minutes,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

async function updateTaskState(req, res) {
  const state = req.body?.state;
  if (!["active", "paused", "archived"].includes(state)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      state: "Choose active, paused or archived.",
    });
  }

  const result = await service.updateTaskState(
    req.params.taskId,
    state,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

async function deleteTask(req, res) {
  const result = await service.deleteTask(
    req.params.taskId,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

module.exports = {
  createTask,
  getTask,
  updateTask,
  deleteTask,
  listTasks,
  listOccurrences,
  completeOccurrence,
  snoozeOccurrence,
  updateTaskState,
};
