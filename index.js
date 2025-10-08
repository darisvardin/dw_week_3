import express from "express";
import multer from "multer";
import fs from "fs";
import pool from "./config/db-pool.js";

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

function home(req, res) {
  res.render("index");
}

//render contact
async function contact(req, res) {
  const query = "SELECT * FROM messages ORDER BY id ASC";
  const result = await pool.query(query);
  res.render("contact", { result });
}

// handle contact add message
async function handleContact(req, res) {
  let { name, email, phone, subject, message } = req.body;
  let messages = { name, email, phone, subject, message };

  const query = `INSERT INTO messages (name, email, phone, subject, message) VALUES ('${messages.name}', '${messages.email}', '${messages.phone}', '${messages.subject}', '${messages.message}')`;
  const result = await pool.query(query);
  res.redirect("/contact");
}

// Edit contact 
async function editContact(req, res) {
  const { id } = req.params;
  const { name, email, phone, subject, message } = req.body;
  const query = `UPDATE messages SET name=$1, email=$2, phone=$3, subject=$4, message=$5 WHERE id=$6`;
  await pool.query(query, [name, email, phone, subject, message, id]);
  res.redirect("/contact");
}

// Delete contact
async function deleteContact(req, res) {
  const { id } = req.params;
  const query = `DELETE FROM messages WHERE id = ${id}`;
  const result = await pool.query(query);
  res.redirect("/contact");
}

function project(req, res) {
  res.render("project", { projects });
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
