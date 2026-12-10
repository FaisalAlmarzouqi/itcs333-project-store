"use strict";

const byId = (id) => document.getElementById(id);
let adminProducts = [];

function errorMessage(status, body) {
  if (body && body.fields) {
    return Object.entries(body.fields)
      .map(([field, rule]) => `${field}: ${rule}`)
      .join(", ");
  }
  const messages = {
    AUTH_REQUIRED: "Please sign in as an admin.",
    FORBIDDEN: "Admin access only.",
    NOT_FOUND: "Product not found.",
    PRODUCT_IN_USE:
      "This product is in a cart or an order and cannot be deleted.",
  };
  return (body && messages[body.error]) || `Request failed (${status}).`;
}

async function adminRequest(path, method = "GET", data = null) {
  const options = { method };
  if (data) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(data);
  }
  const res = await apiFetch(path, options);
  if (!res) return null;
  const body = await res.json().catch(() => null);
  if (res.ok && body) return body;
  showBanner(errorMessage(res.status, body));
  return null;
}

async function loadAdminProducts() {
  const body = await adminRequest("/api/catalog/products");
  if (!body) return;
  adminProducts = body.data;
  byId("product-rows").innerHTML = adminProducts
    .map(
      (p) => `
    <tr>
      <td>${Number(p.id)}</td>
      <td>${escapeHtml(p.name)}</td>
      <td>$${Number(p.price).toFixed(2)}</td>
      <td>${Number(p.stock)}</td>
      <td>
        <button type="button" data-action="edit" data-id="${Number(p.id)}">Edit</button>
        <button type="button" data-action="delete" data-id="${Number(p.id)}">Delete</button>
      </td>
    </tr>`,
    )
    .join("");
}

async function loadCategories() {
  const body = await adminRequest("/api/catalog/categories");
  if (!body) return;
  byId("product-category").innerHTML = body.data
    .map(
      (c) => `<option value="${Number(c.id)}">${escapeHtml(c.name)}</option>`,
    )
    .join("");
}

async function loadSales() {
  const body = await adminRequest("/api/admin/reports/sales");
  if (!body) return;
  byId("revenue").textContent =
    `Total revenue: $${Number(body.revenue).toFixed(2)}`;
  byId("sales-rows").innerHTML = body.data
    .map(
      (o) => `
    <tr>
      <td>${Number(o.order_id)}</td>
      <td>${Number(o.user_id)}</td>
      <td>$${Number(o.total).toFixed(2)}</td>
      <td>${escapeHtml(o.created_at)}</td>
    </tr>`,
    )
    .join("");
}

function resetForm() {
  byId("product-form").reset();
  byId("product-id").value = "";
  byId("form-title").textContent = "Add product";
}

function editProduct(product) {
  byId("product-id").value = product.id;
  byId("product-name").value = product.name;
  byId("product-category").value = product.category_id;
  byId("product-price").value = product.price;
  byId("product-stock").value = product.stock;
  byId("form-title").textContent = `Edit product ${product.id}`;
  byId("product-name").focus();
}

async function saveProduct(event) {
  event.preventDefault();
  hideBanner();
  byId("admin-status").textContent = "";
  const id = byId("product-id").value;
  const body = await adminRequest(
    id ? `/api/admin/products/${id}` : "/api/admin/products",
    id ? "PUT" : "POST",
    {
      name: byId("product-name").value.trim(),
      category_id: Number(byId("product-category").value),
      price: Number(byId("product-price").value),
      stock: Number(byId("product-stock").value),
    },
  );
  if (!body) return;
  byId("admin-status").textContent = "Product saved.";
  resetForm();
  await loadAdminProducts();
}

async function handleProductAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = Number(button.dataset.id);
  hideBanner();
  byId("admin-status").textContent = "";

  if (button.dataset.action === "edit") {
    editProduct(adminProducts.find((p) => p.id === id));
    return;
  }

  if (!confirm("Delete this product?")) return;
  if (!(await adminRequest(`/api/admin/products/${id}`, "DELETE"))) return;
  byId("admin-status").textContent = "Product deleted.";
  resetForm();
  await loadAdminProducts();
}

document.addEventListener("DOMContentLoaded", () => {
  byId("product-form").addEventListener("submit", saveProduct);
  byId("cancel-edit").addEventListener("click", resetForm);
  byId("product-rows").addEventListener("click", handleProductAction);
  loadCategories();
  loadAdminProducts();
  loadSales();
});
