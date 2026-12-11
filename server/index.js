const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

const useSsl =
  Boolean(process.env.DATABASE_URL) ||
  process.env.NODE_ENV === "production" ||
  String(process.env.PG_SSL || "").toLowerCase() === "true";

const pool = new Pool(
  process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: useSsl ? { rejectUnauthorized: false } : false
      }
    : {
        host: process.env.PG_HOST,
        port: Number(process.env.PG_PORT || 5432),
        user: process.env.PG_USER,
        password: process.env.PG_PASSWORD,
        database: process.env.PG_DATABASE,
        ssl: useSsl ? { rejectUnauthorized: false } : false
      }
);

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
    const { employee_code, full_name, role, zone, assigned_station, contact, status } = req.body;
    const result = await pool.query(
      `INSERT INTO employees (employee_code, full_name, role, zone, assigned_station, contact, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        employee_code,
        full_name,
        role,
        zone || null,
        assigned_station || null,
        contact || null,
        status || "Active"
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH update employee details, assignment, status, or admin password reset
app.patch("/api/employees/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, role, zone, assigned_station, contact, status, last_reset, password_hash } = req.body;
    const result = await pool.query(
      `UPDATE employees
       SET full_name = COALESCE($1, full_name),
           role = COALESCE($2, role),
           zone = COALESCE($3, zone),
           assigned_station = COALESCE($4, assigned_station),
           contact = COALESCE($5, contact),
           status = COALESCE($6, status),
           last_reset = COALESCE($7, last_reset),
           password_hash = COALESCE($8, password_hash)
       WHERE id = $9
       RETURNING *`,
      [full_name, role, zone, assigned_station, contact, status, last_reset, password_hash, id]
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
      `SELECT id, employee_code, full_name, role, status, last_reset, password_hash, assigned_station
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
      assignedStation: emp.assigned_station || "",
      status: emp.status
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all customers
app.get("/api/customers", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM customers ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new customer + create Pending meter reading row
app.post("/api/customers", async (req, res) => {
  try {
    const {
      account_id,
      first_name,
      last_name,
      address,
      zone,
      classification,
      primary_contact,
      email,
      meter_serial,
      pipe_size,
      initial_reading,
      status,
      total_due
    } = req.body;

    const result = await pool.query(
      `INSERT INTO customers (
        account_id, first_name, last_name, address, zone,
        classification, primary_contact, email, meter_serial,
        pipe_size, initial_reading, status, total_due
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        account_id,
        first_name,
        last_name,
        address,
        zone || null,
        classification || "Residential",
        primary_contact || null,
        email || null,
        meter_serial || null,
        pipe_size || null,
        Number(initial_reading || 0),
        status || "Active",
        Number(total_due || 0)
      ]
    );

    const newCust = result.rows[0];
    const custFullName = `${newCust.first_name || ""} ${newCust.last_name || ""}`.trim() || "Customer";
    await pool.query(
      `INSERT INTO meter_readings (
        account_no, customer_name, zone, classification,
        assigned_to_me, previous_reading, three_month_avg, status, billing_period
      )
      VALUES ($1, $2, $3, $4, TRUE, $5, 0, 'Pending',
        (SELECT active_billing_period FROM system_settings WHERE id = 1))
      ON CONFLICT (account_no, billing_period) DO NOTHING`,
      [
        newCust.account_id,
        custFullName,
        newCust.zone || "Unassigned Zone",
        newCust.classification || "Residential",
        Number(newCust.initial_reading || 0)
      ]
    );

    res.status(201).json(newCust);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH update an existing customer
app.patch("/api/customers/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      account_id,
      first_name,
      last_name,
      address,
      zone,
      classification,
      primary_contact,
      email,
      meter_serial,
      pipe_size,
      initial_reading,
      status,
      status_reason,
      total_due
    } = req.body;

    const result = await pool.query(
      `UPDATE customers
       SET account_id = COALESCE($1, account_id),
           first_name = COALESCE($2, first_name),
           last_name = COALESCE($3, last_name),
           address = COALESCE($4, address),
           zone = COALESCE($5, zone),
           classification = COALESCE($6, classification),
           primary_contact = COALESCE($7, primary_contact),
           email = COALESCE($8, email),
           meter_serial = COALESCE($9, meter_serial),
           pipe_size = COALESCE($10, pipe_size),
           initial_reading = COALESCE($11, initial_reading),
           status = COALESCE($12, status),
           status_reason = COALESCE($13, status_reason),
           total_due = COALESCE($14, total_due)
       WHERE id = $15
       RETURNING *`,
      [
        account_id,
        first_name,
        last_name,
        address,
        zone,
        classification,
        primary_contact,
        email,
        meter_serial,
        pipe_size,
        initial_reading !== undefined ? Number(initial_reading) : null,
        status,
        status_reason,
        total_due !== undefined ? Number(total_due) : null,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const updatedCust = result.rows[0];
    const cleanLast =
      updatedCust.last_name && updatedCust.last_name !== "—" ? updatedCust.last_name : "";
    const custFullName =
      `${updatedCust.first_name || ""} ${cleanLast}`.trim() || "Customer";

    // Keep linked child tables in sync when customer name/zone/classification changes
    await Promise.all([
      pool.query(
        `UPDATE meter_readings
         SET customer_name = $1,
             zone = COALESCE($2, zone),
             classification = COALESCE($3, classification),
             updated_at = CURRENT_TIMESTAMP
         WHERE account_no = $4`,
        [
          custFullName,
          updatedCust.zone || null,
          updatedCust.classification || null,
          updatedCust.account_id
        ]
      ),
      pool.query(
        `UPDATE reading_audits
         SET customer_name = $1,
             zone = COALESCE($2, zone)
         WHERE account_no = $3`,
        [custFullName, updatedCust.zone || null, updatedCust.account_id]
      ),
      pool.query(
        `UPDATE official_receipts
         SET customer_name = $1
         WHERE account_id = $2`,
        [custFullName, updatedCust.account_id]
      )
    ]);

    res.json(updatedCust);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/// POST /api/auth/change-password (Requires current password)
app.post("/api/auth/change-password", async (req, res) => {
  try {
    const { id, staffId, currentPassword, newPassword } = req.body;

    if (!currentPassword) {
      return res.status(400).json({ error: "Current password is required." });
    }
    if (!newPassword || String(newPassword).trim().length < 4) {
      return res.status(400).json({ error: "New password must be at least 4 characters." });
    }

    let lookupRes;
    if (id) {
      lookupRes = await pool.query(
        "SELECT id, password_hash FROM employees WHERE id = $1 LIMIT 1",
        [Number(id)]
      );
    } else if (staffId) {
      lookupRes = await pool.query(
        `SELECT id, password_hash FROM employees
         WHERE LOWER(employee_code) = LOWER($1) OR LOWER(full_name) = LOWER($1)
         LIMIT 1`,
        [String(staffId).trim()]
      );
    } else {
      return res.status(400).json({ error: "No logged-in employee identified." });
    }

    if (!lookupRes.rows.length) {
      return res.status(404).json({ error: "Employee account not found." });
    }

    const emp = lookupRes.rows[0];
    if (emp.password_hash !== currentPassword) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    const today = new Date().toISOString().split("T")[0];
    const updatedRes = await pool.query(
      `UPDATE employees
       SET password_hash = $1, last_reset = $2
       WHERE id = $3
       RETURNING id, employee_code, full_name, role, status, last_reset`,
      [String(newPassword), today, emp.id]
    );

    res.json({
      success: true,
      lastReset: today,
      employee: updatedRes.rows[0]
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET bills, meter readings, payments, and complaints for a single customer
app.get("/api/customers/:accountId/records", async (req, res) => {
  try {
    const { accountId } = req.params;

    const [billsRes, readingsRes, receiptsRes, complaintsRes] = await Promise.all([
      pool.query(
        "SELECT * FROM customer_bills WHERE account_id = $1 ORDER BY id DESC",
        [accountId]
      ),
      pool.query(
        "SELECT * FROM meter_readings WHERE account_no = $1 ORDER BY id DESC",
        [accountId]
      ),
      pool.query(
        "SELECT * FROM official_receipts WHERE account_id = $1 ORDER BY id DESC",
        [accountId]
      ),
      pool.query(
        "SELECT * FROM complaints WHERE account_id = $1 ORDER BY id DESC",
        [accountId]
      )
    ]);

    const bills = billsRes.rows.map((b) => {
      const originalTotal = Number(b.total_amount ?? b.balance ?? 0);
      const currentBalance = Number(b.balance ?? 0);
      return {
        billNo: b.bill_no,
        period: b.period,
        usage: b.usage,
        total: originalTotal,
        balance: currentBalance,
        status: b.status
      };
    });

    const readings = readingsRes.rows
      .filter((r) => r.current_reading !== null && r.current_reading !== undefined)
      .map((r) => ({
        date: r.read_date || "",
        period: r.period || "Current",
        previous: Number(r.previous_reading ?? 0),
        current: Number(r.current_reading ?? 0),
        consumption: `${Number(r.consumption ?? 0)} m³`
      }));

    const payments = receiptsRes.rows.flatMap((rc) => {
      const paidList = Array.isArray(rc.paid_bills) && rc.paid_bills.length
        ? rc.paid_bills
        : ["—"];
      return paidList.map((billNo) => ({
        receiptNo: rc.or_number,
        date: rc.payment_date || "",
        billNo,
        amount: Number(rc.amount_paid || 0),
        method: rc.payment_method || ""
      }));
    });

    const complaints = complaintsRes.rows.map((c) => ({
      ticketNo: c.ticket_no,
      category: c.category,
      date: c.created_at ? new Date(c.created_at).toISOString().split("T")[0] : "",
      status: c.status
    }));

    res.json({ bills, readings, payments, complaints });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all connection applications
app.get("/api/connections", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM connection_applications ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new connection application
app.post("/api/connections", async (req, res) => {
  try {
    const {
      app_no,
      date_applied,
      app_type,
      applicant_name,
      address,
      zone,
      phone,
      email,
      meter_no,
      pipe_size,
      initial_reading,
      inspector,
      install_date,
      service_fee,
      fee_status,
      status,
      remarks,
      linked_customer_id
    } = req.body;

    const result = await pool.query(
      `INSERT INTO connection_applications (
        app_no, date_applied, app_type, applicant_name, address, zone,
        phone, email, meter_no, pipe_size, initial_reading, inspector,
        install_date, service_fee, fee_status, status, remarks, linked_customer_id
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      RETURNING *`,
      [
        app_no,
        date_applied || new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
        app_type,
        applicant_name,
        address,
        zone || null,
        phone || null,
        email || null,
        meter_no || null,
        pipe_size || null,
        Number(initial_reading || 0),
        inspector || null,
        install_date || null,
        Number(service_fee || 0),
        fee_status || "Unpaid",
        status || "Pending",
        remarks || null,
        linked_customer_id || null
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH update application + auto-register/activate customer when status === "Installed"
app.patch("/api/connections/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      app_type,
      applicant_name,
      address,
      zone,
      phone,
      email,
      meter_no,
      pipe_size,
      initial_reading,
      inspector,
      install_date,
      service_fee,
      fee_status,
      status,
      remarks,
      linked_customer_id
    } = req.body;

    const updatedAppRes = await pool.query(
      `UPDATE connection_applications
       SET app_type = COALESCE($1, app_type),
           applicant_name = COALESCE($2, applicant_name),
           address = COALESCE($3, address),
           zone = COALESCE($4, zone),
           phone = COALESCE($5, phone),
           email = COALESCE($6, email),
           meter_no = COALESCE($7, meter_no),
           pipe_size = COALESCE($8, pipe_size),
           initial_reading = COALESCE($9, initial_reading),
           inspector = COALESCE($10, inspector),
           install_date = COALESCE($11, install_date),
           service_fee = COALESCE($12, service_fee),
           fee_status = COALESCE($13, fee_status),
           status = COALESCE($14, status),
           remarks = COALESCE($15, remarks),
           linked_customer_id = COALESCE($16, linked_customer_id)
       WHERE id = $17
       RETURNING *`,
      [
        app_type,
        applicant_name,
        address,
        zone,
        phone,
        email,
        meter_no,
        pipe_size,
        initial_reading !== undefined ? Number(initial_reading) : null,
        inspector,
        install_date || null,
        service_fee !== undefined ? Number(service_fee) : null,
        fee_status,
        status,
        remarks,
        linked_customer_id,
        id
      ]
    );

    if (updatedAppRes.rows.length === 0) {
      return res.status(404).json({ error: "Application not found" });
    }

    let appRow = updatedAppRes.rows[0];
    let customerRow = null;
    let autoRegistered = false;

    if (appRow.status === "Installed" && !appRow.linked_customer_id) {
      const cleanName = String(appRow.applicant_name || "Customer").trim();
      const parts = cleanName.split(/\s+/).filter(Boolean);
      const firstName = parts[0] || "Customer";
      const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "—";

      const existingCust = await pool.query(
        `SELECT * FROM customers
         WHERE (meter_serial IS NOT NULL AND meter_serial = $1 AND $1 <> '')
            OR (LOWER(first_name) = LOWER($2) AND LOWER(last_name) = LOWER($3))
         LIMIT 1`,
        [appRow.meter_no || "", firstName, lastName]
      );

      if (existingCust.rows.length > 0 && appRow.app_type === "Reconnection") {
        const reactivated = await pool.query(
          `UPDATE customers
           SET status = 'Active',
               meter_serial = COALESCE(NULLIF($1, ''), meter_serial),
               pipe_size = COALESCE(NULLIF($2, ''), pipe_size),
               status_reason = $3
           WHERE id = $4
           RETURNING *`,
          [
            appRow.meter_no || "",
            appRow.pipe_size || "",
            `Reconnected via ${appRow.app_no}`,
            existingCust.rows[0].id
          ]
        );
        customerRow = reactivated.rows[0];
      } else {
        const randomFour = Math.floor(1000 + Math.random() * 9000);
        const newAccountId = `LWD-2026-${randomFour}`;

        const insertedCust = await pool.query(
          `INSERT INTO customers (
            account_id, first_name, last_name, address, zone,
            classification, primary_contact, email, meter_serial,
            pipe_size, initial_reading, status, total_due
          )
          VALUES ($1,$2,$3,$4,$5,'Residential',$6,$7,$8,$9,$10,'Active',0)
          RETURNING *`,
          [
            newAccountId,
            firstName,
            lastName,
            appRow.address,
            appRow.zone || null,
            appRow.phone || null,
            appRow.email || null,
            appRow.meter_no || null,
            appRow.pipe_size || null,
            Number(appRow.initial_reading || 0)
          ]
        );
        customerRow = insertedCust.rows[0];
      }

      const custFullName = `${customerRow.first_name || ""} ${customerRow.last_name || ""}`.trim() || "Customer";
      await pool.query(
        `INSERT INTO meter_readings (
          account_no, customer_name, zone, classification,
          assigned_to_me, previous_reading, three_month_avg, status, billing_period
        )
        VALUES ($1, $2, $3, $4, TRUE, $5, 0, 'Pending',
          (SELECT active_billing_period FROM system_settings WHERE id = 1))
        ON CONFLICT (account_no, billing_period) DO NOTHING`,
        [
          customerRow.account_id,
          custFullName,
          customerRow.zone || "Unassigned Zone",
          customerRow.classification || "Residential",
          Number(customerRow.initial_reading || 0)
        ]
      );

      const linkedUpdate = await pool.query(
        `UPDATE connection_applications
         SET linked_customer_id = $1
         WHERE id = $2
         RETURNING *`,
        [customerRow.account_id, appRow.id]
      );
      appRow = linkedUpdate.rows[0];
      autoRegistered = true;
    }

    res.json({
      application: appRow,
      customer: customerRow,
      autoRegistered
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all complaints
app.get("/api/complaints", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM complaints ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new complaint ticket
app.post("/api/complaints", async (req, res) => {
  try {
    const {
      ticket_no,
      account_id,
      category,
      severity,
      reporter_name,
      contact_phone,
      address,
      zone,
      issue_details,
      assigned_team,
      status
    } = req.body;

    const result = await pool.query(
      `INSERT INTO complaints (
        ticket_no, account_id, category, severity, reporter_name, contact_phone,
        address, zone, issue_details, assigned_team, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *`,
      [
        ticket_no,
        account_id || null,
        category,
        severity,
        reporter_name,
        contact_phone || null,
        address || null,
        zone || null,
        issue_details,
        assigned_team || null,
        status || "Open"
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH update a complaint ticket
app.patch("/api/complaints/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      category,
      severity,
      reporter_name,
      contact_phone,
      address,
      zone,
      issue_details,
      assigned_team,
      status
    } = req.body;

    const result = await pool.query(
      `UPDATE complaints
       SET category = COALESCE($1, category),
           severity = COALESCE($2, severity),
           reporter_name = COALESCE($3, reporter_name),
           contact_phone = COALESCE($4, contact_phone),
           address = COALESCE($5, address),
           zone = COALESCE($6, zone),
           issue_details = COALESCE($7, issue_details),
           assigned_team = COALESCE($8, assigned_team),
           status = COALESCE($9, status)
       WHERE id = $10
       RETURNING *`,
      [
        category,
        severity,
        reporter_name,
        contact_phone,
        address,
        zone,
        issue_details,
        assigned_team,
        status,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Complaint ticket not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all meter readings (always syncs any new customers as Pending)
app.get("/api/meter-readings", async (req, res) => {
  try {
    const now = new Date();
    const period =
      /^\d{4}-\d{2}$/.test(req.query.period || "")
        ? req.query.period
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    await pool.query(
      `INSERT INTO meter_readings (
         account_no, customer_name, zone, classification,
         assigned_to_me, previous_reading, three_month_avg, status, billing_period
       )
       SELECT
         c.account_id,
         COALESCE(NULLIF(TRIM(COALESCE(c.first_name,'') || ' ' || COALESCE(c.last_name,'')), ''), 'Customer'),
         COALESCE(c.zone, 'Unassigned Zone'),
         COALESCE(c.classification, 'Residential'),
         TRUE,
         COALESCE(
           (SELECT m.current_reading FROM meter_readings m
             WHERE m.account_no = c.account_id
               AND m.billing_period < $1::text
               AND m.current_reading IS NOT NULL
             ORDER BY m.billing_period DESC LIMIT 1),
           c.initial_reading, 0),
         COALESCE(
           (SELECT ROUND(AVG(t.consumption)) FROM (
              SELECT m.consumption FROM meter_readings m
               WHERE m.account_no = c.account_id
                 AND m.billing_period < $1::text
                 AND m.consumption IS NOT NULL
               ORDER BY m.billing_period DESC LIMIT 3) t),
           0),
         'Pending',
         $1::text
       FROM customers c
       ON CONFLICT (account_no, billing_period) DO NOTHING`,
      [period]
    );

    const result = await pool.query(
      "SELECT * FROM meter_readings WHERE billing_period = $1::text ORDER BY id ASC",
      [period]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new meter reading record
app.post("/api/meter-readings", async (req, res) => {
  try {
    const {
      account_no,
      customer_name,
      zone,
      classification,
      assigned_to_me,
      previous_reading,
      three_month_avg,
      current_reading,
      read_date,
      consumption,
      est_bill,
      field_note,
      status
    } = req.body;

    const result = await pool.query(
      `INSERT INTO meter_readings (
        account_no, customer_name, zone, classification,
        assigned_to_me, previous_reading, three_month_avg,
        current_reading, read_date, consumption, est_bill,
        field_note, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      RETURNING *`,
      [
        account_no,
        customer_name,
        zone || null,
        classification || "Residential",
        assigned_to_me !== undefined ? Boolean(assigned_to_me) : true,
        Number(previous_reading || 0),
        Number(three_month_avg || 0),
        current_reading !== null && current_reading !== undefined ? Number(current_reading) : null,
        read_date || null,
        consumption !== null && consumption !== undefined ? Number(consumption) : null,
        est_bill !== null && est_bill !== undefined ? Number(est_bill) : null,
        field_note || null,
        status || "Pending"
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH submit/update a meter reading
app.patch("/api/meter-readings/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      current_reading,
      read_date,
      consumption,
      est_bill,
      field_note,
      status,
      assigned_to_me
    } = req.body;

    const result = await pool.query(
      `UPDATE meter_readings
       SET current_reading = COALESCE($1, current_reading),
           read_date = COALESCE($2, read_date),
           consumption = COALESCE($3, consumption),
           est_bill = COALESCE($4, est_bill),
           field_note = COALESCE($5, field_note),
           status = COALESCE($6, status),
           assigned_to_me = COALESCE($7, assigned_to_me),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING *`,
      [
        current_reading !== undefined ? Number(current_reading) : null,
        read_date,
        consumption !== undefined ? Number(consumption) : null,
        est_bill !== undefined ? Number(est_bill) : null,
        field_note,
        status,
        assigned_to_me !== undefined ? Boolean(assigned_to_me) : null,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Meter reading record not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all reading audits (syncs submitted meter_readings if present)
app.get("/api/reading-audits", async (req, res) => {
  try {
    const settingsRes = await pool.query(
      "SELECT active_billing_period, high_consumption_threshold FROM system_settings WHERE id = 1 LIMIT 1"
    );
    const activePeriod = settingsRes.rows[0]?.active_billing_period || "2026-12";
    const highThreshold = Number(settingsRes.rows[0]?.high_consumption_threshold ?? 30);

    // Build a readable fallback label like "Dec 2026" from "2026-12"
    const [yr, mo] = activePeriod.split("-");
    const monthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const fallbackReadDate =
      yr && mo && monthShort[Number(mo) - 1]
        ? `${monthShort[Number(mo) - 1]} ${yr}`
        : activePeriod;

    const submittedRes = await pool.query(
      `SELECT * FROM meter_readings
      WHERE status = 'Submitted'
        AND current_reading IS NOT NULL
        AND billing_period = $1::text`,
      [activePeriod]
    );

    for (const m of submittedRes.rows) {
      const consumption = Number(
        m.consumption ?? (Number(m.current_reading) - Number(m.previous_reading || 0))
      );
      const avg = Number(m.three_month_avg || 25);
      const isHigh = consumption > avg * 1.4 || consumption > highThreshold;
      const flag = isHigh ? "High" : "Normal";
      const correctionStatus = isHigh ? "Pending (New)" : "Original";

      await pool.query(
        `INSERT INTO reading_audits (
          account_no, customer_name, period, read_date, zone,
          classification, assigned_to_me, previous_reading,
          current_reading, consumption, flag, correction_status, correction_reason
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'')
        ON CONFLICT (account_no, period) DO NOTHING`,
        [
          m.account_no,
          m.customer_name,
          activePeriod,
          m.read_date || fallbackReadDate,
          m.zone || "Unassigned Zone",
          (m.classification || "residential").toLowerCase(),
          m.assigned_to_me !== false,
          Number(m.previous_reading || 0),
          Number(m.current_reading || 0),
          consumption,
          flag,
          correctionStatus
        ]
      );
    }

    const result = await pool.query(
      "SELECT * FROM reading_audits ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH approve/reject or apply a reading correction
app.patch("/api/reading-audits/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const {
      current_reading,
      consumption,
      flag,
      correction_status,
      correction_reason
    } = req.body;

    const result = await pool.query(
      `UPDATE reading_audits
       SET current_reading = COALESCE($1, current_reading),
           consumption = COALESCE($2, consumption),
           flag = COALESCE($3, flag),
           correction_status = COALESCE($4, correction_status),
           correction_reason = COALESCE($5, correction_reason)
       WHERE id = $6
       RETURNING *`,
      [
        current_reading !== undefined ? Number(current_reading) : null,
        consumption !== undefined ? Number(consumption) : null,
        flag,
        correction_status,
        correction_reason,
        id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Reading audit record not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET accounts + unpaid bills for cashiering
app.get("/api/payments/accounts", async (req, res) => {
  try {
    const settingsRes = await pool.query(
      "SELECT active_billing_period, due_date_window FROM system_settings WHERE id = 1 LIMIT 1"
    );
    const activePeriod = settingsRes.rows[0]?.active_billing_period || "2026-12";
    const dueWindow = Number(settingsRes.rows[0]?.due_date_window ?? 15);

    const submittedReadings = await pool.query(
      `SELECT * FROM meter_readings
       WHERE status = 'Submitted'
         AND COALESCE(est_bill, 0) > 0
         AND billing_period = $1::text`,
      [activePeriod]
    );

    for (const r of submittedReadings.rows) {
      const billNo = `BILL-${activePeriod}-${r.account_no}`;
      const billAmount = Number(r.est_bill || 0);
      await pool.query(
        `INSERT INTO customer_bills (account_id, bill_no, period, usage, due_date, status, total_amount, balance)
         VALUES ($1, $2, $3, $4, CURRENT_DATE + $5::int, 'Unpaid', $6, $6)
         ON CONFLICT (bill_no) DO NOTHING`,
        [
          r.account_no,
          billNo,
          activePeriod,
          `${Number(r.consumption || 0)} m³`,
          dueWindow,
          billAmount
        ]
      );
    }

    const custRes = await pool.query("SELECT * FROM customers ORDER BY id ASC");
    const billsRes = await pool.query("SELECT * FROM customer_bills ORDER BY id ASC");

    const billsByAccount = new Map();
    for (const b of billsRes.rows) {
      if (!billsByAccount.has(b.account_id)) billsByAccount.set(b.account_id, []);
      billsByAccount.get(b.account_id).push(b);
    }

    const accounts = custRes.rows.map((c) => ({
      id: c.account_id,
      name: `${c.first_name || ""} ${c.last_name || ""}`.trim() || "Customer",
      address: c.address || "",
      zone: c.zone || "—",
      classification: c.classification || "Residential",
      status: c.status || "Active",
      bills: (billsByAccount.get(c.account_id) || []).map((b) => ({
        billNo: b.bill_no,
        period: b.period,
        usage: b.usage,
        dueDate: b.due_date || "",
        status: b.status,
        total: Number(b.total_amount ?? b.balance ?? 0),
        balance: Number(b.balance || 0)
      }))
    }));

    res.json(accounts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST process payment, mark bills Paid, and insert official receipt
app.post("/api/payments/process", async (req, res) => {
  try {
    const {
      or_number,
      account_id,
      customer_name,
      payor_name,
      paid_bills,
      bill_allocations,
      amount_paid,
      amount_tendered,
      change_amount,
      payment_date,
      payment_method,
      check_ref_no,
      remarks
    } = req.body;

    const totalPaymentToApply = Number(amount_paid || 0);
    let remainingToAllocate = totalPaymentToApply;

    const billList = Array.isArray(paid_bills) ? paid_bills : [];
    const allocationsMap = new Map(
      Array.isArray(bill_allocations)
        ? bill_allocations.map((item) => [item.billNo, Number(item.applyAmount || 0)])
        : []
    );

    for (const billNo of billList) {
      if (remainingToAllocate <= 0) break;

      const billRes = await pool.query(
        `SELECT bill_no, balance
         FROM customer_bills
         WHERE bill_no = $1 AND account_id = $2
         LIMIT 1`,
        [billNo, account_id]
      );
      if (!billRes.rows.length) continue;

      const currentBalance = Number(billRes.rows[0].balance || 0);
      const requestedApply = allocationsMap.has(billNo)
        ? allocationsMap.get(billNo)
        : remainingToAllocate;
      const applied = Math.max(0, Math.min(currentBalance, requestedApply, remainingToAllocate));
      const newBalance = Math.max(0, Number((currentBalance - applied).toFixed(2)));
      const newStatus = newBalance <= 0.009 ? "Paid" : "Unpaid";

      await pool.query(
        `UPDATE customer_bills
         SET balance = $1, status = $2
         WHERE bill_no = $3 AND account_id = $4`,
        [newBalance, newStatus, billNo, account_id]
      );

      remainingToAllocate = Number((remainingToAllocate - applied).toFixed(2));
    }

    const remainingRes = await pool.query(
      `SELECT COALESCE(SUM(balance), 0) AS remaining
       FROM customer_bills
       WHERE account_id = $1 AND status = 'Unpaid'`,
      [account_id]
    );
    const remainingBalance = Number(remainingRes.rows[0]?.remaining || 0);

    await pool.query(
      `UPDATE customers
       SET total_due = $1
       WHERE account_id = $2`,
      [remainingBalance, account_id]
    );

    const receiptRes = await pool.query(
      `INSERT INTO official_receipts (
        or_number, account_id, customer_name, payor_name,
        paid_bills, amount_paid, amount_tendered, change_amount,
        payment_date, payment_method, check_ref_no, remarks
      )
      VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12)
      RETURNING *`,
      [
        or_number,
        account_id,
        customer_name,
        payor_name,
        JSON.stringify(billList),
        totalPaymentToApply,
        Number(amount_tendered || 0),
        Number(change_amount || 0),
        payment_date,
        payment_method,
        check_ref_no || null,
        remarks || null
      ]
    );

    res.status(201).json({
      receipt: receiptRes.rows[0],
      remainingBalance
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all official receipts for Payment History
app.get("/api/payments/receipts", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM official_receipts ORDER BY id DESC"
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function formatLocalDate(val) {
  if (!val) return "";
  if (typeof val === "string") {
    const match = val.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function extractPeriodKey(val) {
  if (!val) return null;
  if (typeof val === "string") {
    const ymMatch = val.match(/^(\d{4}-\d{2})(?:$|[-T\s])/);
    if (ymMatch) return ymMatch[1];
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// GET live dashboard overview & monthly period breakdown
app.get("/api/dashboard", async (req, res) => {
  try {
    const year = String(req.query.year || "2026");
    const settingsRes = await pool.query(
      "SELECT active_billing_period FROM system_settings WHERE id = 1 LIMIT 1"
    );
    const activePeriod = settingsRes.rows[0]?.active_billing_period || null;

    const [
      custRes,
      billsRes,
      receiptsRes,
      auditsRes,
      ticketsRes,
      appsRes,
      monthlyAuditsRes
    ] = await Promise.all([
      pool.query("SELECT * FROM customers"),
      pool.query("SELECT * FROM customer_bills"),
      pool.query("SELECT * FROM official_receipts"),
      pool.query("SELECT * FROM reading_audits"),
      pool.query("SELECT * FROM complaints"),
      pool.query("SELECT * FROM connection_applications"),
      pool.query(
        `SELECT period, COALESCE(SUM(consumption), 0) AS total_consumption
         FROM reading_audits
         WHERE period LIKE $1
         GROUP BY period`,
        [`${year}-%`]
      )
    ]);

    const customers = custRes.rows;
    const bills = billsRes.rows;
    const receipts = receiptsRes.rows;
    const audits = auditsRes.rows;
    const tickets = ticketsRes.rows;
    const apps = appsRes.rows;

    const totalCustomers = customers.length;
    const activeCount = customers.filter((c) => c.status === "Active").length;
    const disconnectedCount = customers.filter((c) => c.status === "Disconnected").length;
    const inactiveCount = customers.filter((c) => c.status === "Inactive").length;

    const totalCollected = receipts.reduce((sum, r) => sum + Number(r.amount_paid || 0), 0);
    const todayStr = new Date().toISOString().split("T")[0];
    const todayCollected = receipts
      .filter((r) => String(r.payment_date || "").slice(0, 10) === todayStr)
      .reduce((sum, r) => sum + Number(r.amount_paid || 0), 0);

    const unpaidBills = bills.filter((b) => b.status === "Unpaid" && Number(b.balance || 0) > 0);
    const unpaidTotal = unpaidBills.reduce((sum, b) => sum + Number(b.balance || 0), 0);
    const overdueBills = unpaidBills.filter((b) => b.due_date && String(b.due_date) < todayStr);
    const overdueTotal = overdueBills.reduce((sum, b) => sum + Number(b.balance || 0), 0);

    const pendingAudits = audits.filter((a) => a.correction_status === "Pending (New)").length;
    const openTickets = tickets.filter((t) => t.status === "Open" || t.status === "In Progress").length;
    const inProgressApps = apps.filter((a) => !["Installed", "Cancelled"].includes(a.status)).length;

    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const monthShort = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    const periodMap = new Map();
    for (let m = 12; m >= 1; m--) {
      const mm = String(m).padStart(2, "0");
      const key = `${year}-${mm}`;
      periodMap.set(key, {
        period: key,
        label: `${monthShort[m - 1]} ${year} (${key})`,
        monthShort: monthNames[m - 1],
        consumption: 0,
        billed: 0,
        collected: 0
      });
    }

    for (const row of monthlyAuditsRes.rows) {
      const pKey = String(row.period || "").trim();
      if (periodMap.has(pKey)) {
        periodMap.get(pKey).consumption = Number(row.total_consumption || 0);
      }
    }

    for (const b of bills) {
      const pKey =
        b.period && /^\d{4}-\d{2}$/.test(b.period)
          ? b.period
          : b.created_at
            ? `${new Date(b.created_at).getFullYear()}-${String(new Date(b.created_at).getMonth() + 1).padStart(2, "0")}`
            : null;
      if (pKey && periodMap.has(pKey)) {
        const originalBillTotal = b.total_amount ?? b.amount ?? b.bill_amount ?? b.balance ?? 0;
        periodMap.get(pKey).billed += Number(originalBillTotal || 0);
      }
    }

    for (const rc of receipts) {
      const pDate = rc.payment_date || rc.created_at;
      const d = pDate ? new Date(pDate) : null;
      if (d && !Number.isNaN(d.getTime())) {
        const pKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (periodMap.has(pKey)) {
          periodMap.get(pKey).collected += Number(rc.amount_paid || 0);
        }
      }
    }

    const periods = Array.from(periodMap.values());
    const activePeriodRow = periods.find((p) => p.period === activePeriod);
    const totalConsumption = Number(activePeriodRow?.consumption || 0);

    res.json({
      kpis: {
        totalCustomers,
        activeCount,
        disconnectedCount,
        inactiveCount,
        totalCollected,
        todayCollected,
        unpaidTotal,
        unpaidCount: unpaidBills.length,
        overdueCount: overdueBills.length,
        overdueTotal,
        totalConsumption,
        pendingAudits,
        openTickets,
        inProgressApps
      },
      periods
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET system settings (returns the single configuration row)
app.get("/api/settings", async (req, res) => {
  try {
    await pool.query(
      "INSERT INTO system_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING"
    );
    const result = await pool.query(
      "SELECT * FROM system_settings WHERE id = 1 LIMIT 1"
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update system settings
app.put("/api/settings", async (req, res) => {
  try {
    const {
      district_name,
      tin_header,
      office_address,
      contact_number,
      official_email,
      currency_symbol,
      min_allowance,
      res_min_charge,
      res_excess_rate,
      com_min_charge,
      com_excess_rate,
      inst_min_charge,
      inst_excess_rate,
      active_billing_period,
      due_date_window,
      grace_period,
      late_penalty_pct,
      reconnection_fee,
      new_connection_fee,
      high_consumption_threshold
    } = req.body;

    const result = await pool.query(
      `INSERT INTO system_settings (
        id, district_name, tin_header, office_address, contact_number,
        official_email, currency_symbol, min_allowance,
        res_min_charge, res_excess_rate, com_min_charge, com_excess_rate,
        inst_min_charge, inst_excess_rate,
        active_billing_period, due_date_window, grace_period,
        late_penalty_pct, reconnection_fee, new_connection_fee,
        high_consumption_threshold, updated_at
      )
      VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,CURRENT_TIMESTAMP)
      ON CONFLICT (id) DO UPDATE SET
        district_name = EXCLUDED.district_name,
        tin_header = EXCLUDED.tin_header,
        office_address = EXCLUDED.office_address,
        contact_number = EXCLUDED.contact_number,
        official_email = EXCLUDED.official_email,
        currency_symbol = EXCLUDED.currency_symbol,
        min_allowance = EXCLUDED.min_allowance,
        res_min_charge = EXCLUDED.res_min_charge,
        res_excess_rate = EXCLUDED.res_excess_rate,
        com_min_charge = EXCLUDED.com_min_charge,
        com_excess_rate = EXCLUDED.com_excess_rate,
        inst_min_charge = EXCLUDED.inst_min_charge,
        inst_excess_rate = EXCLUDED.inst_excess_rate,
        active_billing_period = EXCLUDED.active_billing_period,
        due_date_window = EXCLUDED.due_date_window,
        grace_period = EXCLUDED.grace_period,
        late_penalty_pct = EXCLUDED.late_penalty_pct,
        reconnection_fee = EXCLUDED.reconnection_fee,
        new_connection_fee = EXCLUDED.new_connection_fee,
        high_consumption_threshold = EXCLUDED.high_consumption_threshold,
        updated_at = CURRENT_TIMESTAMP
      RETURNING *`,
      [
        district_name || "SAWASA Water District",
        tin_header || "",
        office_address || "",
        contact_number || "",
        official_email || "",
        currency_symbol || "₱",
        Number(min_allowance ?? 10),
        Number(res_min_charge ?? 220),
        Number(res_excess_rate ?? 28),
        Number(com_min_charge ?? 440),
        Number(com_excess_rate ?? 45),
        Number(inst_min_charge ?? 350),
        Number(inst_excess_rate ?? 35),
        active_billing_period || "2026-12",
        Number(due_date_window ?? 15),
        Number(grace_period ?? 5),
        Number(late_penalty_pct ?? 10),
        Number(reconnection_fee ?? 500),
        Number(new_connection_fee ?? 2500),
        Number(high_consumption_threshold ?? 50)
      ]
    );

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET all zones
app.get("/api/zones", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM system_zones ORDER BY id ASC");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST a new zone
app.post("/api/zones", async (req, res) => {
  try {
    const zoneName = String(req.body.zone_name || "").trim();
    const description = String(req.body.description || "").trim();
    if (!zoneName) {
      return res.status(400).json({ error: "Zone name is required." });
    }

    const result = await pool.query(
      `INSERT INTO system_zones (zone_name, description)
       VALUES ($1, $2)
       RETURNING *`,
      [zoneName, description]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH rename/update a zone and optionally sync across tables
app.patch("/api/zones/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const newZoneName = String(req.body.zone_name || "").trim();
    const description = req.body.description !== undefined ? String(req.body.description).trim() : null;

    if (!newZoneName) {
      return res.status(400).json({ error: "Zone name is required." });
    }

    const existingRes = await pool.query("SELECT * FROM system_zones WHERE id = $1", [id]);
    if (!existingRes.rows.length) {
      return res.status(404).json({ error: "Zone not found." });
    }

    const oldZoneName = existingRes.rows[0].zone_name;

    const updatedRes = await pool.query(
      `UPDATE system_zones
       SET zone_name = $1,
           description = COALESCE($2, description)
       WHERE id = $3
       RETURNING *`,
      [newZoneName, description, id]
    );

    if (oldZoneName && oldZoneName !== newZoneName) {
      await Promise.all([
        pool.query("UPDATE customers SET zone = $1 WHERE zone = $2", [newZoneName, oldZoneName]),
        pool.query("UPDATE meter_readings SET zone = $1 WHERE zone = $2", [newZoneName, oldZoneName]),
        pool.query("UPDATE complaints SET zone = $1 WHERE zone = $2", [newZoneName, oldZoneName]),
        pool.query("UPDATE connection_applications SET zone = $1 WHERE zone = $2", [newZoneName, oldZoneName])
      ]);
    }

    res.json(updatedRes.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE a zone
app.delete("/api/zones/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deletedRes = await pool.query(
      "DELETE FROM system_zones WHERE id = $1 RETURNING *",
      [id]
    );
    if (!deletedRes.rows.length) {
      return res.status(404).json({ error: "Zone not found." });
    }
    res.json({ deleted: true, zone: deletedRes.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5500;
app.listen(PORT, () => {
  console.log(`SAWASA PostgreSQL API running on http://localhost:${PORT}`);
});