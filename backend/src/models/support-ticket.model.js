const mongoose = require("mongoose");

/**
 * Support/misuse reports raised from the app and worked by an Admin.
 */
const supportTicketSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true },
    requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reportedUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    relationshipId: { type: mongoose.Schema.Types.ObjectId, ref: "CareRelationship" },

    category: {
      type: String,
      enum: [
        "account",
        "login_problem",
        "task_problem",
        "notification_problem",
        "privacy_complaint",
        "unknown_connection",
        "misuse",
        "technical",
        "other",
      ],
      required: true,
    },

    message: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open" },

    assignedAdminId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolution: { type: String },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

supportTicketSchema.index({ reference: 1 }, { unique: true });
supportTicketSchema.index({ requesterUserId: 1, createdAt: -1 });
supportTicketSchema.index({ status: 1, createdAt: 1 });
supportTicketSchema.index({ assignedAdminId: 1, status: 1 });

module.exports =
  mongoose.models.SupportTicket ||
  mongoose.model("SupportTicket", supportTicketSchema, "supportTickets");
module.exports.supportTicketSchema = supportTicketSchema;
