export function getDashboard(req, res) {
  res.status(200).json({
    success: true,
    data: {
      institution: 'Connected University',
      application: 'EDMO 360 Campaign Planner',
      phase: 1,
      statusMessage: 'Campaign management coming soon.',
      user: req.user,
    },
  });
}
