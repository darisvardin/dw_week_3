import hbs from "hbs";
import fs from "fs";
import express from "express";
import multer from "multer";
import path from "path";
import bcrypt from "bcrypt";
import flash from "express-flash";
import session from "express-session";
import pool from "./config/db-pool.js";

const app = express();
const port = 3000;

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "./src/assets/uploads");
  },
  filename: function (req, file, cb) {
    cb(null, file.fieldname + Date.now() + path.extname(file.originalname));
  },
});
const upload = multer({ storage });

app.set("view engine", "hbs");
app.set("views", "src/views");

app.use("/assets", express.static("src/assets"));
app.use(express.urlencoded({ extended: false }));
app.use(flash());
app.use(
  session({
    secret: "secretKey",
    resave: false,
    saveUninitialized: true,
  })
);

// req : dari client ke server
// res : dari server ke client

// async =  kode dieksekusi berdasarkan waktu eksekusi
// sync = kode dieksekusi berdasarkan urutan

app.get("/", home);

app.get("/contact", contact);
app.post("/contact", handleContact);
app.post("/contact/:id/delete", deleteContact);
app.post("/contact/:id/edit", editContact);

app.get("/project", project);
app.post("/project", upload.single("image"), handleProject);
app.get("/project/:id", projectDetail);
app.post("/project/:id/delete", deleteProject);

app.get("/login", login);
app.post("/login", handleLogin);

app.get("/register", register);
app.post("/register", handleRegister);

app.get("/logout", logout);

// cek koneksi database
app.get("/db", async (req, res) => {
  try {
    const client = await pool.connect();
    client.release();
    res.send(`Connected to PostgreSQL!`);
  } catch (err) {
    console.error("Error connecting to PostgreSQL:", err);
    res.status(500).send("Error connecting to database");
  }
});

// tampil database
app.get("/projects", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM projects ORDER BY id DESC");
    res.render("projects", { projects: result.rows });
  } catch (err) {
    res.status(500).send("Database error: " + err.message);
  }
});

app.listen(port, () => {
  console.log(`App listening at http://localhost:${port}`);
});

async function home(req, res) {
  let userData;
  if (req.session.user) {
    userData = { name: req.session.user.name, email: req.session.user.email };
  }

  res.render("index", { userData });
}

//render contact
async function contact(req, res) {
  const query = "SELECT * FROM messages ORDER BY id ASC";
  const result = await pool.query(query);

  let userData;
  if (req.session.user) {
    userData = { name: req.session.user.name, email: req.session.user.email };
  }

  res.render("contact", { result, userData });
}

// handle contact add message
async function handleContact(req, res) {
  let { name, email, phone, subject, message } = req.body;
  let messages = { name, email, phone, subject, message };

  const query = `INSERT INTO messages (name, email, phone, subject, message) VALUES ('${messages.name}', '${messages.email}', '${messages.phone}', '${messages.subject}', '${messages.message}')`;
  const result = await pool.query(query);
  res.redirect("/contact");
}

// Edit message
async function editContact(req, res) {
  const { id } = req.params;
  const { name, email, phone, subject, message } = req.body;
  const query = `UPDATE messages SET name=$1, email=$2, phone=$3, subject=$4, message=$5 WHERE id=$6`;
  await pool.query(query, [name, email, phone, subject, message, id]);
  res.redirect("/contact");
}

// Delete message
async function deleteContact(req, res) {
  const { id } = req.params;
  const query = `DELETE FROM messages WHERE id = ${id}`;
  const result = await pool.query(query);
  res.redirect("/contact");
}

function login(req, res) {
  res.render("login", { message: req.flash("error") });
}

async function handleLogin(req, res) {
  const { email, password } = req.body;

  const isRegistered = await pool.query(
    `SELECT * FROM public.user WHERE email='${email}'`
  );

  if (isRegistered.rows.length === 0) {
    req.flash("error", "Email not registered");
    return res.redirect("/login");
  }

  const isMatch = await bcrypt.compare(password, isRegistered.rows[0].password);

  if (!isMatch) {
    req.flash("error", "Invalid password");
    return res.redirect("/login");
  }

  req.session.user = {
    name: isRegistered.rows[0].name,
    email: isRegistered.rows[0].email,
  };

  res.redirect("/");
}

//render register
function register(req, res) {
  res.render("register", { message: req.flash("error") });
}

// handle register
async function handleRegister(req, res) {
  let { name, email, password } = req.body;

  const isRegistered = await pool.query(
    `SELECT * FROM public.user WHERE email='${email}'`
  );

  if (isRegistered.rows.length > 0) {
    req.flash("error", "Email already registered");
    return res.redirect("/register");
  }

  // hash password
  const hashedPassword = await bcrypt.hash(password, 10);

  const query = `INSERT INTO public.user (name, email, password) VALUES ('${name}', '${email}', '${hashedPassword}')`;
  const result = await pool.query(query);
  res.redirect("/login");
}

function logout(req, res) {
  req.session.destroy();
  res.redirect("/");
}

hbs.registerHelper("formatDate", function (dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d)) return dateStr;
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
});

async function project(req, res) {
  const query = "SELECT * FROM projects ORDER BY id DESC";
  const result = await pool.query(query);

  let userData;
  if (req.session.user) {
    userData = { name: req.session.user.name, email: req.session.user.email };
  }

  const projects = result.rows.map((row) => {
    let techArr = [];
    if (row.tech) {
      if (Array.isArray(row.tech)) {
        techArr = row.tech;
      } else if (typeof row.tech === "string") {
        try {
          techArr = JSON.parse(row.tech);
        } catch {
          techArr = row.tech.split(",").map((t) => t.trim());
        }
      }
    }
    return {
      ...row,
      nodejs: techArr.includes("Node Js"),
      reactjs: techArr.includes("React Js"),
      nextjs: techArr.includes("Next Js"),
      typescript: techArr.includes("TypeScript"),
      image: row.image ? `/assets/uploads/${row.image}` : "",
    };
  });

  res.render("project", { projects, userData });
}

async function handleProject(req, res) {
  let { title, start_date, end_date, description, tech } = req.body;
  // tech pakai string
  let techArr = [];
  if (Array.isArray(tech)) {
    techArr = tech;
  } else if (typeof tech === "string") {
    techArr = [tech];
  }
  const techStr = JSON.stringify(techArr);
  const image = req.file ? req.file.filename : "";

  const query = `INSERT INTO projects (title, start_date, end_date, description, tech, image) VALUES ($1, $2, $3, $4, $5, $6)`;
  await pool.query(query, [
    title,
    start_date,
    end_date,
    description,
    techStr,
    image,
  ]);
  res.redirect("/project");
}

async function projectDetail(req, res) {
  const { id } = req.params;
  const result = await pool.query("SELECT * FROM projects WHERE id = $1", [id]);
  if (result.rows.length === 0) {
    return res.status(404).send("Project not found");
  }
  const row = result.rows[0];
  let techArr = [];
  if (row.tech) {
    try {
      techArr = JSON.parse(row.tech);
    } catch {
      techArr = row.tech.split(",").map((t) => t.trim());
    }
  }
  const project = {
    ...row,
    nodejs: techArr.includes("Node Js"),
    reactjs: techArr.includes("React Js"),
    nextjs: techArr.includes("Next Js"),
    typescript: techArr.includes("TypeScript"),
    image: row.image ? `/assets/uploads/${row.image}` : "",
  };
  res.render("detail", { project });
}

async function deleteProject(req, res) {
  const { id } = req.params;

  const getQuery = `SELECT image FROM projects WHERE id = $1`;
  const getResult = await pool.query(getQuery, [id]);
  if (getResult.rows.length > 0) {
    const imageFile = getResult.rows[0].image;
    if (imageFile) {
      const filePath = `src/assets/uploads/${imageFile}`;
      fs.unlink(filePath, () => {
        
      });
    }
  }
  const delQuery = `DELETE FROM projects WHERE id = $1`;
  await pool.query(delQuery, [id]);
  res.redirect("/project");
}
