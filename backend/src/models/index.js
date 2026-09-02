/**
 * Single import point for every Mongoose model.
 *
 * The migration script and the runtime application both require models from
 * here, so a schema can never drift between "what the database was created
 * with" and "what the API validates against".
 */
module.exports = {
  User: require("./user.model"),
  CareRelationship: require("./care-relationship.model"),
  Task: require("./task.model"),
  TaskOccurrence: require("./task-occurrence.model"),
  CheckInSchedule: require("./check-in-schedule.model"),
  CheckIn: require("./check-in.model"),
  Device: require("./device.model"),
  AuthSession: require("./auth-session.model"),
  Notification: require("./notification.model"),
  MediaAsset: require("./media-asset.model"),
  OtpRecord: require("./otp-record.model"),
  ReportExport: require("./report-export.model"),
  SupportTicket: require("./support-ticket.model"),
  AuditLog: require("./audit-log.model"),
  SystemSettings: require("./system-settings.model"),
  ActivityAlert: require("./activity-alert.model"),
};
