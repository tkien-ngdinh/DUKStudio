'use strict';

const pool = require('./pool');

function formatServices(rows) {
  const services = new Map();
  for (const row of rows) {
    if (!services.has(row.service_id)) {
      // Packages are ordered by price within a service.
      services.set(row.service_id, {
        id: row.service_id,
        title: row.title,
        description: row.description,
        unit: row.price_unit,
        startingPrice: row.price_vnd,
        packages: [],
      });
    }

    const deposit30 = Math.floor((row.price_vnd * 30 + 50) / 100);
    services.get(row.service_id).packages.push({
      id: row.package_id,
      name: row.package_name,
      price: row.price_vnd,
      durationHours: row.shoot_minutes / 60,
      editedPhotos: row.max_select,
      deposit30,
      remaining70: row.price_vnd - deposit30,
      features: row.includes,
    });
  }
  return [...services.values()];
}

async function readCatalog(serviceId = null) {
  // Keep the established display order for known entries, followed by new IDs.
  const { rows: servicePackages } = await pool.query(
    `SELECT s.id AS service_id, s.name AS title, s.description,
            p.id AS package_id, p.name AS package_name, p.price_vnd, p.price_unit,
            p.shoot_minutes, p.max_select, p.includes
     FROM services s
     JOIN packages p ON p.service_id = s.id
     WHERE ($1::text IS NULL OR s.id = $1)
     ORDER BY array_position(ARRAY['svc-tot-nghiep', 'svc-ky-yeu', 'svc-chan-dung']::text[], s.id),
              s.id, p.price_vnd, p.id`,
    [serviceId],
  );
  if (serviceId !== null && servicePackages.length === 0) return null;

  const [extras, accessories, photos, reviews] = await Promise.all([
    pool.query(
      `SELECT id, name FROM extras
       ORDER BY array_position(ARRAY['ex-makeup', 'ex-hair', 'ex-gown', 'ex-flowers']::text[], id), id`,
    ),
    pool.query(
      `SELECT id, name, price_vnd AS price, unit, description FROM accessories
       ORDER BY array_position(ARRAY['acc-cu-nhan', 'acc-hoa-cam-tay', 'acc-bang-ten']::text[], id), id`,
    ),
    pool.query(
      `SELECT id, title, regexp_replace(service_id, '^svc-', 's-') AS category, url, description
       FROM sample_photos
       WHERE ($1::text IS NULL OR service_id = $1)
       ORDER BY id`,
      [serviceId],
    ),
    pool.query(
      `SELECT r.id, r.author AS "customerName", p.name AS service, r.stars AS rating,
              r.body AS comment, to_char(r.review_date, 'YYYY-MM-DD') AS date
       FROM catalog_reviews r
       JOIN packages p ON p.id = r.package_id
       WHERE ($1::text IS NULL OR p.service_id = $1)
       ORDER BY r.review_date DESC, (r.id LIKE 'rv-%') DESC, r.id`,
      [serviceId],
    ),
  ]);

  return {
    services: formatServices(servicePackages),
    extras: extras.rows,
    accessories: accessories.rows,
    samplePhotos: photos.rows,
    reviews: reviews.rows,
  };
}

module.exports = { readCatalog };
