const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.PG_HOST,
  port: Number(process.env.PG_PORT || 5432),
  user: process.env.PG_USER,
  password: process.env.PG_PASSWORD,
  database: process.env.PG_DATABASE
});

// Test PostgreSQL connection
app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS server_time");
    res.json({
      connected: true,
      database: process.env.PG_DATABASE,
      server_time: result.rows[0].server_time
    });
  } catch (err) {
    res.status(500).json({ connected: false, error: err.message });
  }
});

// GET all employees
app.get("/api/employees", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM employees ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new employee
app.post("/api/employees", async (req, res) => {
  try {
    const { employee_code, full_name, role, zone, contact, status } = req.body;
    const result = await pool.query(
      `INSERT INTO employees (employee_code, full_name, role, zone, contact, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        employee_code,
        full_name,
        role,
        zone || null,
        contact || null,
        status || "Active"
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH update employee status/details
app.patch("/api/employees/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, role, zone, contact, status } = req.body;
    const result = await pool.query(
      `UPDATE employees
       SET full_name = COALESCE($1, full_name),
           role = COALESCE($2, role),
           zone = COALESCE($3, zone),
           contact = COALESCE($4, contact),
           status = COALESCE($5, status)
       WHERE id = $6
       RETURNING *`,
      [full_name, role, zone, contact, status, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Employee not found" });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required." });
    }

    const cleanUser = String(username).trim();
    const result = await pool.query(
      `SELECT id, employee_code, full_name, role, status, last_reset, password_hash
       FROM employees
       WHERE LOWER(employee_code) = LOWER($1) OR LOWER(full_name) = LOWER($1)
       LIMIT 1`,
      [cleanUser]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Employee account not found." });
    }

    const emp = result.rows[0];

    if (emp.status !== "Active") {
      return res.status(403).json({ error: "This employee account is inactive." });
    }

    if (emp.password_hash !== password) {
      return res.status(401).json({ error: "Incorrect password." });
    }

    res.json({
      id: emp.id,
      staffId: emp.employee_code,
      name: emp.full_name,
      username: emp.full_name,
      role: emp.role,
      status: emp.status
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5500;
app.listen(PORT, () => {
  console.log(`SAWASA PostgreSQL API running on http://localhost:${PORT}`);
});