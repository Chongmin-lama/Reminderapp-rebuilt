const express = require("express");
const controller = require("../controllers/task.controller");
const fileController = require("../controllers/file.controller");
const {
  requireAuth,
  requireRole,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");

const router = express.Router();

router.use(requireAuth, requirePasswordChanged);

// Creating and changing tasks is a caregiver action; the service additionally
// requires the manageTasks permission on the specific care relationship.
router.post("/", requireRole("primary"), controller.createTask);
router.get("/", controller.listTasks);
router.patch("/:taskId", requireRole("primary"), controller.updateTask);
router.delete("/:taskId", requireRole("primary"), controller.deleteTask);
router.patch(
  "/:taskId/state",
  requireRole("primary"),
  controller.updateTaskState,
);

// Occurrences are the dated instances both roles work with.
router.get("/occurrences", controller.listOccurrences);
router.get("/:taskId", requireRole("primary"), controller.getTask);

// Completion is deliberately restricted to the Secondary role: a caregiver
// cannot mark someone else's task done, which is what makes the completion
// record actual evidence rather than an assumption.
router.post(
  "/occurrences/:occurrenceId/complete",
  requireRole("secondary"),
  controller.completeOccurrence,
);
router.post(
  "/occurrences/:occurrenceId/snooze",
  requireRole("secondary"),
  controller.snoozeOccurrence,
);

// Voice reminders: the survey's most requested extra feature (33.3%).
// The audio is an ordinary uploaded file; these endpoints own the association
// between a recording and a task.
router.post(
  "/:taskId/voice-reminder",
  requireRole("primary"),
  fileController.attachVoiceReminder,
);
router.get("/:taskId/voice-reminder", fileController.getVoiceReminder);
router.delete(
  "/:taskId/voice-reminder",
  requireRole("primary"),
  fileController.deleteVoiceReminder,
);

module.exports = router;
