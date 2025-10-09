import express from "express";
import multer from "multer";
import fs from "fs";
import bcrypt from "bcrypt";
import flash from "express-flash";
import session from "express-session";
import pool from "./config/db-pool.js";
import { log } from "console";

const app = express();
const port = 3000;

const uploadDir = "src/assets/uploads";
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + "-" + file.originalname.replace(/\s+/g, "_"));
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

function deleteProject(req, res) {
  const { id } = req.params;
  const idx = projects.findIndex((project) => project.id == id);
  if (idx !== -1) {
    projects.splice(idx, 1);
  }
  res.redirect("/project");
}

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

async function project(req, res) {
  let userData;
  if (req.session.user) {
    userData = { name: req.session.user.name, email: req.session.user.email };
  }

  res.render("project", { projects, userData });
}

let projects = [];

function handleProject(req, res) {
  let {
    title,
    startDate,
    endDate,
    description,
    nodejs,
    reactjs,
    nextjs,
    typescript,
  } = req.body;

  if (!title || !startDate || !endDate || !description) {
    return res.status(400).send("All fields are required.");
  }

  const techStack = {
    nodejs: !!nodejs,
    reactjs: !!reactjs,
    nextjs: !!nextjs,
    typescript: !!typescript,
  };

  let projectImage =
    "https://image.web.id/images/Implementasi_Error_Handler_di_Express.js_dan_Mongoose.png";
  if (req.file) {
    projectImage = "/assets/uploads/" + req.file.filename;
  }

  let project = {
    id: Date.now(),
    title: title.trim(),
    startDate,
    endDate,
    description: description.trim(),
    ...techStack,
    image: projectImage,
  };
  projects.push(project);
  res.redirect("/project");
}

function projectDetail(req, res) {
  let { id } = req.params;
  let project = projects.find((project) => project.id == id);
  if (!project) {
    return res.status(404).send("Project not found");
  }
  res.render("detail", { project });
}
