// Uploads after a product was saved with the new form
// (POST/PUT /admin/products): each colour's new photos, and the product's
// own extra photos. Photos go up one request per colour (max 10 files).

const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } };

const upload = (axiosSecure, productId, productColorId, files) => {
  const body = new FormData();
  files.forEach((file) => body.append('myfiles', file));
  if (productColorId) body.append('productColorId', String(productColorId));
  return axiosSecure.post(`/admin/products/${productId}/pictures`, body, MULTIPART);
};

/**
 * `saved` = the saved product (its `colours` have the row ids); a form
 * colour is matched by its colour (unique within a product).
 * Returns the names of what failed ([] = all uploaded).
 */
export async function uploadProductPhotos(
  axiosSecure,
  saved,
  formColours,
  extraFiles = [],
  colourName = () => 'a colour',
) {
  const failed = [];
  for (const colour of formColours) {
    if (!colour.files?.length) continue;
    const wanted = colour.colorId === '' ? null : Number(colour.colorId);
    const row = (saved?.colours || []).find((c) => (c.colorId ?? null) === wanted);
    if (!row) {
      failed.push(colourName(colour));
      continue;
    }
    try {
      await upload(axiosSecure, saved.id, row.id, colour.files);
    } catch (err) {
      console.error(err);
      failed.push(colourName(colour));
    }
  }
  if (extraFiles.length) {
    try {
      await upload(axiosSecure, saved.id, null, extraFiles);
    } catch (err) {
      console.error(err);
      failed.push('the extra images');
    }
  }
  return failed;
}
