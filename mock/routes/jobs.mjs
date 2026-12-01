import { findUserByToken, getJobs, findJobById, updateJob, addJobPreview, nextPreviewId } from '../data/store.mjs';

const ALLOWED_STATUSES = ['Chưa bắt đầu', 'Đang làm', 'Hoàn thành'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB
const PREVIEW_TYPES = new Set(['image/jpeg', 'image/png']);

async function readPreviewFile(req) {
  if (!Buffer.isBuffer(req.body)) return null;
  try {
    const response = new Response(req.body, {
      headers: { 'Content-Type': req.headers['content-type'] }
    });
    const file = (await response.formData()).get('file');
    return file && typeof file !== 'string' && file.name && file.size > 0 ? file : null;
  } catch {
    return null;
  }
}

/**
 * Register staff job management routes (serving Step G8)
 * @param {import('../server.mjs').Router} router
 */
export function register(router) {
  // GET /api/staff/jobs
  router.get('/api/staff/jobs', async (req, res) => {
    const authHeader = req.headers['authorization'];
    const user = findUserByToken(authHeader);

    if (!user) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or expired authentication token'
        }
      });
    }

    if (user.role !== 'staff') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied. Staff role required'
        }
      });
    }

    const jobs = getJobs(user.id);
    return res.status(200).json({ jobs });
  });

  // PATCH /api/staff/jobs/:id
  router.patch('/api/staff/jobs/:id', async (req, res) => {
    const authHeader = req.headers['authorization'];
    const user = findUserByToken(authHeader);

    if (!user) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or expired authentication token'
        }
      });
    }

    if (user.role !== 'staff') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied. Staff role required'
        }
      });
    }

    const jobId = req.params.id;
    const job = findJobById(jobId);
    if (!job) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: `Job ${jobId} not found`
        }
      });
    }

    if (job.staffId !== user.id) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied. This job is assigned to another staff member'
        }
      });
    }

    const { status } = req.body || {};
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid job status',
          fields: {
            status: 'Status must be one of: Chưa bắt đầu, Đang làm, Hoàn thành'
          }
        }
      });
    }

    const updated = updateJob(jobId, { status });
    return res.status(200).json({
      job: {
        id: updated.id,
        bookingId: updated.bookingId,
        status: updated.status,
        updatedAt: '2026-10-17T14:05:00Z'
      }
    });
  });

  // POST /api/staff/jobs/:id/previews
  router.post('/api/staff/jobs/:id/previews', async (req, res) => {
    const authHeader = req.headers['authorization'];
    const user = findUserByToken(authHeader);

    if (!user) {
      return res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or expired authentication token'
        }
      });
    }

    if (user.role !== 'staff') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied. Staff role required'
        }
      });
    }

    const jobId = req.params.id;
    const job = findJobById(jobId);
    if (!job) {
      return res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: `Job ${jobId} not found`
        }
      });
    }

    if (job.staffId !== user.id) {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Access denied. This job is assigned to another staff member'
        }
      });
    }

    const file = await readPreviewFile(req);
    if (!file) {
      return res.status(400).json({
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid preview upload',
          fields: { file: 'A PNG or JPEG file is required' }
        }
      });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return res.status(400).json({
        error: {
          code: 'BAD_REQUEST',
          message: 'File exceeds maximum size limit of 10MB',
          fields: {
            file: 'File size must not exceed 10MB'
          }
        }
      });
    }

    if (!PREVIEW_TYPES.has(file.type)) {
      return res.status(400).json({
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid file format',
          fields: {
            file: 'Only JPEG and PNG image files are permitted'
          }
        }
      });
    }

    const filename = file.name;
    const preview = {
      id: nextPreviewId(),
      jobId: job.id,
      filename,
      url: `/uploads/${filename}`,
      size: file.size,
      uploadedAt: '2026-10-17T16:15:00Z'
    };

    addJobPreview(job.id, preview);

    return res.status(201).json({
      success: true,
      preview
    });
  });
}
