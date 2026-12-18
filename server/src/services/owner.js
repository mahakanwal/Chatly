function isOwner(user) {
  const email = process.env.ADMIN_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(process.env.ADMIN_ENABLED === 'true' && email && user?.emailVerified &&
    !user.isDeleted && !user.isBot && user.email === email);
}

function ownerOnly(req, res, next) {
  if (!isOwner(req.user)) return res.sendStatus(403);
  next();
}
module.exports = { isOwner, ownerOnly };
