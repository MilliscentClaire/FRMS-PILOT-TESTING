// Member roster ("sub-profile") routes.
//
//   GET    /api/roster   -> { access, members }   (members limited to what the caller may see)
//   POST   /api/roster   -> add a member to one of the caller's own scopes
//   PATCH  /api/roster   -> edit a member inside the caller's own scopes
//   DELETE /api/roster   -> remove a member inside the caller's own scopes
//
// Editing is limited to the owner (adviser -> own orgs, dean -> own department, unit head -> own unit).
// Admins (GBMO / VPAA) and the OSA Director can read every roster but get 403 on any write.

import { getRosterAccess } from '../../lib/rosterScopes.js';

const MAX = { fullName: 120, position: 80, email: 160, idNumber: 40, contactNo: 40, notes: 1000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value, max) {
  if (value === undefined || value === null) return undefined;
  return String(value).trim().slice(0, max);
}

/** Validates + normalises member fields. Returns { data } or { error }. */
export function parseMemberInput(body, { partial = false } = {}) {
  const data = {};
  const fullName = clean(body.fullName, MAX.fullName);
  const position = clean(body.position, MAX.position);
  if (!partial || fullName !== undefined) {
    if (!fullName) return { error: 'Full name is required.' };
    data.fullName = fullName;
  }
  if (!partial || position !== undefined) {
    if (!position) return { error: 'Role / position is required.' };
    data.position = position;
  }
  for (const key of ['email', 'idNumber', 'contactNo', 'notes']) {
    const v = clean(body[key], MAX[key]);
    if (v !== undefined) data[key] = v || null;
  }
  if (data.email && !EMAIL_RE.test(data.email)) return { error: 'Email address is not valid.' };
  if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
  return { data };
}

export function registerRosterRoutes(app, { prisma, authenticateToken }) {
  async function loadAccess(req) {
    const dbUser = req.user?.id ? await prisma.user.findUnique({ where: { id: req.user.id } }) : null;
    if (!dbUser) return { dbUser: null, access: getRosterAccess(null) };
    // Endorsed (temporary) sessions never get roster access, even though they inherit a role.
    const access = getRosterAccess({ ...dbUser, isEndorsed: Boolean(req.user?.isEndorsed) });
    return { dbUser, access };
  }

  app.get('/api/roster', authenticateToken, async (req, res) => {
    try {
      const { access } = await loadAccess(req);
      if (access.mode === 'none') return res.status(403).json({ error: 'No roster access for this account.' });
      const where =
        access.scopeType === 'all'
          ? { scopeType: { not: 'org_directory' } }
          : { scopeType: { not: 'org_directory' }, scopeName: { in: access.scopeNames.length ? access.scopeNames : ['__none__'] } };
      const members = await prisma.rosterMember.findMany({
        where,
        orderBy: [{ scopeName: 'asc' }, { position: 'asc' }, { fullName: 'asc' }],
      });
      res.json({ access, members });
    } catch (error) {
      console.error('GET /api/roster error:', error);
      res.status(500).json({ error: 'Failed to load roster' });
    }
  });

  app.post('/api/roster', authenticateToken, async (req, res) => {
    try {
      const { dbUser, access } = await loadAccess(req);
      if (access.mode !== 'edit') {
        return res.status(403).json({ error: 'You can view rosters but only the owning head / adviser can edit them.' });
      }
      const scopeName = clean(req.body.scopeName, 191) || (access.scopeNames.length === 1 ? access.scopeNames[0] : '');
      if (!scopeName || !access.scopeNames.includes(scopeName)) {
        return res.status(403).json({ error: 'You can only add members to your own organization / department / unit.' });
      }
      const parsed = parseMemberInput(req.body);
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      const member = await prisma.rosterMember.create({
        data: {
          ...parsed.data,
          scopeType: access.scopeType,
          scopeName,
          addedByName: dbUser.name,
          addedByEmail: dbUser.email,
        },
      });
      res.status(201).json(member);
    } catch (error) {
      console.error('POST /api/roster error:', error);
      res.status(500).json({ error: 'Failed to add member' });
    }
  });

  app.patch('/api/roster', authenticateToken, async (req, res) => {
    try {
      const { access } = await loadAccess(req);
      if (access.mode !== 'edit') return res.status(403).json({ error: 'Only the owning head / adviser can edit this roster.' });
      const { id } = req.body;
      if (!id) return res.status(400).json({ error: 'Member id is required.' });
      const existing = await prisma.rosterMember.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Member not found.' });
      if (existing.scopeType === 'org_directory') {
        return res.status(403).json({ error: 'Accredited organization directory entries can only be edited via /api/organizations.' });
      }
      if (!access.scopeNames.includes(existing.scopeName)) {
        return res.status(403).json({ error: 'This member belongs to another organization / department / unit.' });
      }
      const parsed = parseMemberInput(req.body, { partial: true });
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      const member = await prisma.rosterMember.update({ where: { id }, data: parsed.data });
      res.json(member);
    } catch (error) {
      console.error('PATCH /api/roster error:', error);
      res.status(500).json({ error: 'Failed to update member' });
    }
  });

  app.delete('/api/roster', authenticateToken, async (req, res) => {
    try {
      const { access } = await loadAccess(req);
      if (access.mode !== 'edit') return res.status(403).json({ error: 'Only the owning head / adviser can edit this roster.' });
      const { id } = req.body;
      if (!id) return res.status(400).json({ error: 'Member id is required.' });
      const existing = await prisma.rosterMember.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Member not found.' });
      if (existing.scopeType === 'org_directory') {
        return res.status(403).json({ error: 'Accredited organization directory entries can only be edited via /api/organizations.' });
      }
      if (!access.scopeNames.includes(existing.scopeName)) {
        return res.status(403).json({ error: 'This member belongs to another organization / department / unit.' });
      }
      await prisma.rosterMember.delete({ where: { id } });
      res.json({ success: true });
    } catch (error) {
      console.error('DELETE /api/roster error:', error);
      res.status(500).json({ error: 'Failed to remove member' });
    }
  });
}
