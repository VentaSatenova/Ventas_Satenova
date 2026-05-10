import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import fs from "fs";

dotenv.config();

// Load Firebase Config
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf-8"));
const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route: Send Email
  app.post("/api/send-email", async (req, res) => {
    const { requestData } = req.body;

    if (!requestData) {
      return res.status(400).json({ error: "Faltan datos de la solicitud" });
    }

    try {
      // 1. Fetch Admin Email from Firestore
      const settingsSnap = await getDoc(doc(db, "settings", "general"));
      const adminEmail = settingsSnap.exists() ? settingsSnap.data().adminEmail : process.env.SMTP_USER;

      if (!adminEmail) {
        return res.status(400).json({ error: "Email de administrador no configurado en la base de datos." });
      }

      // 2. Transporter configuration
      if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        console.warn("Credenciales SMTP ausentes.");
        return res.status(503).json({ error: "Aviso: El servidor de correo no está configurado (variables SMTP)." });
      }

      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port: parseInt(process.env.SMTP_PORT || "465"),
        secure: process.env.SMTP_PORT === "465",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
        tls: {
          rejectUnauthorized: false
        }
      });

      // 3. Format components
      const summaryItems = requestData.resumen_pedido.map((item: any) => `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">
            <strong>${item.name}</strong><br/>
            ${item.m2 ? `<small>Superficie: ${item.m2}m²</small>` : ""}
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #eee; text-align: right;">
            ${(item.totalPrice * 1.21).toFixed(2)}€
          </td>
        </tr>
      `).join("");

      const html = `
        <div style="font-family: sans-serif; color: #333; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
          <h2 style="color: #F27D26; text-align: center;">Nueva Solicitud de ${requestData.tipo === 'PEDIDO' ? 'Pedido' : 'Valoración'}</h2>
          
          <div style="background: #f9f9f9; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
            <p><strong>Nombre:</strong> ${requestData.cliente.nombre}</p>
            <p><strong>Email:</strong> ${requestData.cliente.email}</p>
            <p><strong>Teléfono:</strong> ${requestData.cliente.telefono}</p>
            <p><strong>Fecha/Hora:</strong> ${new Date(requestData.timestamp).toLocaleString()}</p>
          </div>

          <h3 style="border-bottom: 2px solid #F27D26; padding-bottom: 5px;">Detalle del Pedido</h3>
          <table style="width: 100%; border-collapse: collapse;">
            <thead>
              <tr style="background: #efefef;">
                <th style="padding: 10px; text-align: left;">Producto</th>
                <th style="padding: 10px; text-align: right;">Precio (IVA inc.)</th>
              </tr>
            </thead>
            <tbody>
              ${summaryItems}
            </tbody>
            <tfoot>
              <tr>
                <td style="padding: 10px; font-weight: bold; text-align: right;">Total Estimado:</td>
                <td style="padding: 10px; font-weight: bold; text-align: right; color: #F27D26;">
                  ${(requestData.total_estimado * 1.21).toFixed(2)}€
                </td>
              </tr>
            </tfoot>
          </table>

          <div style="margin-top: 30px; font-size: 12px; color: #777; text-align: center;">
            <p>Este es un correo automático generado por SATENOVA App.</p>
          </div>
        </div>
      `;

      await transporter.sendMail({
        from: `"${process.env.SMTP_FROM_NAME || "SATENOVA"}" <${process.env.SMTP_USER}>`,
        to: adminEmail,
        subject: `[${requestData.tipo}] Nueva solicitud de ${requestData.cliente.nombre}`,
        html,
      });

      res.status(200).json({ success: true });
    } catch (error: any) {
      console.error("Error al enviar email:", error);
      
      if (error.code === 'EAUTH' || (error.response && error.response.includes('535-5.7.8'))) {
        return res.status(401).json({ 
          error: "ERROR DE AUTENTICACIÓN GMAIL: 1. Activa 'Verificación en dos pasos' en tu cuenta de Google. 2. Crea una 'Contraseña de aplicación' en https://myaccount.google.com/apppasswords y úsala en Settings en lugar de tu contraseña normal." 
        });
      }

      res.status(500).json({ error: "Error interno al enviar el correo: " + (error.message || "Desconocido") });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
