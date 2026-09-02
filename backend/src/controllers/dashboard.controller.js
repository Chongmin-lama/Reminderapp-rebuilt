const service = require("../services/dashboard.service");

async function getCaregiverDashboard(req, res) {
  const result = await service.getCaregiverDashboard(req.auth);
  res.json({ data: result });
}

async function getSecondaryHome(req, res) {
  const result = await service.getSecondaryHome(req.auth);
  res.json({ data: result });
}

module.exports = { getCaregiverDashboard, getSecondaryHome };
