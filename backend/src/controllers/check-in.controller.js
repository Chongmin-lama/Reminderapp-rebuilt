const service = require("../services/check-in.service");
const {
  validateSubmitCheckIn,
  validateListCheckInsQuery,
  validateUpdateSchedule,
} = require("../validators/check-in.validator");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function submitCheckIn(req, res) {
  const input = validateSubmitCheckIn(req.body);
  const result = await service.submitCheckIn(input, req.auth, requestContext(req));
  res.status(result.edited || result.replayed ? 200 : 201).json({ data: result });
}

async function getToday(req, res) {
  const result = await service.getToday(req.auth);
  res.json({ data: result });
}

async function listCheckIns(req, res) {
  const filters = validateListCheckInsQuery(req.query);
  const result = await service.listCheckIns(filters, req.auth);
  res.json({ data: result });
}

async function getStatusSummary(req, res) {
  const result = await service.getStatusSummary(req.params.secondaryUserId, req.auth);
  res.json({ data: result });
}

async function updateSchedule(req, res) {
  const input = validateUpdateSchedule(req.body);
  const result = await service.updateSchedule(
    req.params.secondaryUserId,
    input,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

module.exports = {
  submitCheckIn,
  getToday,
  listCheckIns,
  getStatusSummary,
  updateSchedule,
};
