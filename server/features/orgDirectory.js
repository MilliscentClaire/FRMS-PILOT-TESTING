// Live OSA Accredited Organizations Directory routes.
// Editable exclusively by the OSA Director (`faculty` + `sac`, e.g. Sir Geo) and Global Administrator.
// Persisted inside RosterMember (scopeType: 'org_directory') so the locked 14-table 3NF schema & ERD stay intact.

import {
  canManageOrgDirectory,
  mergeAccreditedDirectory,
  parseUserOrganizationNames,
} from '../../lib/sponsorRoutingUtils.js';

export const ORG_DIRECTORY_SCOPE_TYPE = 'org_directory';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanText(value, maxLen = 191) {
  return String(value ?? '').trim().slice(0, maxLen);
}

export async function loadLiveOrgDirectory(prisma) {
  const rows = await prisma.rosterMember.findMany({
    where: { scopeType: ORG_DIRECTORY_SCOPE_TYPE, isActive: true },
    orderBy: [{ updatedAt: 'asc' }],
  });
  const overrides = [];
  for (const row of rows) {
    if (!row.notes) continue;
    try {
      const parsed = JSON.parse(row.notes);
      if (parsed && typeof parsed === 'object' && parsed.name) {
        overrides.push(parsed);
      }
    } catch {
      // Ignore malformed legacy notes
    }
  }
  return mergeAccreditedDirectory(overrides);
}

async function findUserByEmailCI(prisma, email) {
  const trimmed = cleanText(email, 160);
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const exactLower = await prisma.user.findUnique({ where: { email: lower } });
  if (exactLower) return exactLower;
  if (trimmed !== lower) {
    return prisma.user.findUnique({ where: { email: trimmed } });
  }
  return null;
}

async function syncUserOrgMembership(prisma, email, orgName, action) {
  const user = await findUserByEmailCI(prisma, email);
  if (!user) return { found: false };

  const currentList = parseUserOrganizationNames(user.organizations);
  const needle = orgName.trim().toLowerCase();
  let nextList = currentList;

  if (action === 'add') {
    if (!currentList.some((o) => o.toLowerCase() === needle)) {
      nextList = [...currentList, orgName];
    }
  } else if (action === 'remove') {
    nextList = currentList.filter((o) => o.toLowerCase() !== needle);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      organizations: nextList.length > 0 ? JSON.stringify(nextList) : null,
    },
  });
  return { found: true, userId: user.id, name: user.name };
}

export function registerOrgDirectoryRoutes(app, { prisma, authenticateToken, logActivity }) {
  app.get('/api/organizations', authenticateToken, async (req, res) => {
    try {
      const actor = req.user?.id
        ? await prisma.user.findUnique({ where: { id: req.user.id } })
        : null;
      const canManage = canManageOrgDirectory({
        ...actor,
        isEndorsed: Boolean(req.user?.isEndorsed),
      });
      const organizations = await loadLiveOrgDirectory(prisma);
      const myOrganizations = parseUserOrganizationNames(actor?.organizations);

      if (!canManage) {
        return res.json({ organizations, canManage: false, myOrganizations });
      }

      const [facultyCandidates, studentCandidates] = await Promise.all([
        prisma.user.findMany({
          where: { role: 'faculty', status: 'active' },
          select: { id: true, name: true, email: true, subtype: true, department: true, organizations: true },
          orderBy: { name: 'asc' },
        }),
        prisma.user.findMany({
          where: { role: 'student', status: 'active' },
          select: { id: true, name: true, email: true, department: true, idNumber: true, organizations: true },
          orderBy: { name: 'asc' },
        }),
      ]);

      return res.json({
        organizations,
        canManage: true,
        myOrganizations,
        facultyCandidates,
        studentCandidates,
      });
    } catch (error) {
      console.error('GET /api/organizations error:', error);
      return res.status(500).json({ error: 'Failed to load accredited organizations directory.' });
    }
  });

  app.put('/api/organizations', authenticateToken, async (req, res) => {
    try {
      const actor = req.user?.id
        ? await prisma.user.findUnique({ where: { id: req.user.id } })
        : null;
      if (!canManageOrgDirectory({ ...actor, isEndorsed: Boolean(req.user?.isEndorsed) })) {
        return res.status(403).json({
          error: 'Only the OSA Director or Global Administrator may update the Accredited Organizations Directory.',
        });
      }

      const name = cleanText(req.body.name, 191);
      const category = cleanText(req.body.category, 80) || 'Academic';
      const department = cleanText(req.body.department, 160) || 'Office of Student Affairs';
      const presidentName = cleanText(req.body.presidentName, 120);
      const presidentEmail = cleanText(req.body.presidentEmail, 160).toLowerCase();
      const presidentTitle = cleanText(req.body.presidentTitle, 80) || 'President';
      const adviserListed = Boolean(req.body.adviserListed);
      const adviserName = adviserListed ? cleanText(req.body.adviserName, 120) : '';
      const adviserEmail = adviserListed ? cleanText(req.body.adviserEmail, 160).toLowerCase() : '';

      if (!name) {
        return res.status(400).json({ error: 'Organization name is required.' });
      }
      if (!presidentName || !presidentEmail || !EMAIL_RE.test(presidentEmail)) {
        return res.status(400).json({ error: 'Valid organization President / Head name and email are required.' });
      }
      if (adviserListed && (!adviserName || !adviserEmail || !EMAIL_RE.test(adviserEmail))) {
        return res.status(400).json({ error: 'Valid Official Adviser name and email are required when a faculty adviser is assigned.' });
      }

      const liveDirectory = await loadLiveOrgDirectory(prisma);
      const prevOrg =
        liveDirectory.find((o) => o.name.trim().toLowerCase() === name.toLowerCase()) || null;
      const canonicalName = prevOrg ? prevOrg.name : name;

      const updatedRecord = {
        name: canonicalName,
        category,
        department,
        presidentName,
        presidentEmail,
        presidentTitle,
        adviserName,
        adviserEmail,
        adviserListed,
      };

      const existingOverride = await prisma.rosterMember.findFirst({
        where: { scopeType: ORG_DIRECTORY_SCOPE_TYPE, scopeName: canonicalName },
      });

      const payloadData = {
        scopeType: ORG_DIRECTORY_SCOPE_TYPE,
        scopeName: canonicalName,
        fullName: presidentName,
        position: presidentTitle,
        email: presidentEmail,
        notes: JSON.stringify(updatedRecord),
        isActive: true,
        addedByName: actor.name,
        addedByEmail: actor.email,
      };

      if (existingOverride) {
        await prisma.rosterMember.update({
          where: { id: existingOverride.id },
          data: payloadData,
        });
      } else {
        await prisma.rosterMember.create({ data: payloadData });
      }

      const warnings = [];

      // Synchronize User.organizations for outgoing & incoming President
      if (prevOrg?.presidentEmail && prevOrg.presidentEmail.toLowerCase() !== presidentEmail) {
        await syncUserOrgMembership(prisma, prevOrg.presidentEmail, canonicalName, 'remove');
      }
      const presSync = await syncUserOrgMembership(prisma, presidentEmail, canonicalName, 'add');
      if (!presSync.found) {
        warnings.push(
          `Saved "${presidentName}" (${presidentEmail}) in the OSA Directory; no portal login account exists for ${presidentEmail} yet (it will link automatically when created/registered).`,
        );
      }

      // Synchronize User.organizations for outgoing & incoming Official Adviser
      if (
        prevOrg?.adviserEmail &&
        (!adviserListed || prevOrg.adviserEmail.toLowerCase() !== adviserEmail)
      ) {
        await syncUserOrgMembership(prisma, prevOrg.adviserEmail, canonicalName, 'remove');
      }
      if (adviserListed && adviserEmail) {
        const advSync = await syncUserOrgMembership(prisma, adviserEmail, canonicalName, 'add');
        if (!advSync.found) {
          warnings.push(
            `Saved "${adviserName}" (${adviserEmail}) as Adviser in the OSA Directory; no faculty login account exists for ${adviserEmail} yet.`,
          );
        }
      }

      // Synchronize the organization head row inside `scopeType: 'org'` RosterMember
      if (prevOrg?.presidentEmail && prevOrg.presidentEmail.toLowerCase() !== presidentEmail) {
        const oldHead = await prisma.rosterMember.findFirst({
          where: { scopeType: 'org', scopeName: canonicalName, email: prevOrg.presidentEmail },
        });
        if (oldHead) {
          await prisma.rosterMember.update({
            where: { id: oldHead.id },
            data: { isActive: false },
          });
        }
      }
      const currentHead = await prisma.rosterMember.findFirst({
        where: { scopeType: 'org', scopeName: canonicalName, email: presidentEmail },
      });
      if (currentHead) {
        await prisma.rosterMember.update({
          where: { id: currentHead.id },
          data: {
            fullName: presidentName,
            position: presidentTitle,
            isActive: true,
            addedByName: actor.name,
            addedByEmail: actor.email,
          },
        });
      } else {
        await prisma.rosterMember.create({
          data: {
            scopeType: 'org',
            scopeName: canonicalName,
            fullName: presidentName,
            position: presidentTitle,
            email: presidentEmail,
            notes: 'Updated via OSA Accredited Organizations Directory.',
            addedByName: actor.name,
            addedByEmail: actor.email,
          },
        });
      }

      if (typeof logActivity === 'function') {
        await logActivity(prisma, {
          action: 'OSA_ORG_DIRECTORY_UPDATED',
          entityType: 'OrganizationDirectory',
          entityId: canonicalName,
          oldValue: prevOrg,
          newValue: updatedRecord,
          performedBy: actor.email,
          userId: actor.id,
        });
      }

      const organizations = await loadLiveOrgDirectory(prisma);
      return res.json({ organization: updatedRecord, organizations, warnings });
    } catch (error) {
      console.error('PUT /api/organizations error:', error);
      return res.status(500).json({ error: 'Failed to update accredited organization directory.' });
    }
  });
}
