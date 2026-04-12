import { NextResponse } from "next/server";
import { createUser } from "@/lib/db";
import { createPasswordHash } from "@/lib/auth";

// ⚠️ TEMPORARY SETUP ENDPOINT - DELETE AFTER FIRST USE!
// This creates the initial admin user automatically

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Create the first admin user
    const passwordHash = createPasswordHash("admin123");
    const user = await createUser({
      email: "admin@brahmieduhub.in",
      passwordHash,
      name: "Admin User",
      role: "super_admin"
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>✅ Setup Complete</title>
        <style>
          body { 
            background: #0a0a0a; 
            color: #0f0; 
            font-family: monospace; 
            padding: 40px;
            line-height: 1.8;
          }
          .success { 
            background: #0f0; 
            color: #000; 
            padding: 20px; 
            margin: 20px 0;
            font-weight: bold;
            font-size: 18px;
            border-radius: 5px;
          }
          .info { 
            background: #222; 
            padding: 20px; 
            margin: 20px 0;
            border: 2px solid #0f0;
            border-radius: 5px;
          }
          h1 { color: #ff0; }
          a { 
            color: #0ff; 
            text-decoration: none;
            font-weight: bold;
          }
          a:hover { text-decoration: underline; }
          .warning {
            background: #f00;
            color: #fff;
            padding: 15px;
            margin: 20px 0;
            border-radius: 5px;
          }
        </style>
      </head>
      <body>
        <h1>✅ Admin User Created Successfully!</h1>
        
        <div class="success">
          Setup complete! Your admin user has been created.
        </div>

        <div class="info">
          <strong>Login Credentials:</strong><br><br>
          Email: admin@brahmieduhub.in<br>
          Password: admin123<br>
          Role: super_admin<br><br>
          <strong>User ID:</strong> ${user.id}
        </div>

        <div class="info">
          <strong>Next Steps:</strong><br><br>
          1. <a href="/leads">Go to Login Page →</a><br>
          2. Login with the credentials above<br>
          3. Change your password in the profile settings<br>
          4. Delete this setup endpoint: /app/api/setup/route.ts
        </div>

        <div class="warning">
          ⚠️ IMPORTANT: Delete /app/api/setup/route.ts after first use!
        </div>
      </body>
      </html>
    `;

    return new Response(html, {
      headers: {
        'Content-Type': 'text/html',
        'Cache-Control': 'no-store',
      }
    });

  } catch (error: any) {
    // Check if user already exists
    if (error?.message?.includes('duplicate') || error?.message?.includes('already exists')) {
      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>ℹ️ User Already Exists</title>
          <style>
            body { 
              background: #0a0a0a; 
              color: #0f0; 
              font-family: monospace; 
              padding: 40px;
              line-height: 1.8;
            }
            .info { 
              background: #440; 
              color: #ff0; 
              padding: 20px; 
              margin: 20px 0;
              font-weight: bold;
              font-size: 18px;
              border-radius: 5px;
            }
            .credentials {
              background: #222;
              padding: 20px;
              margin: 20px 0;
              border: 2px solid #0f0;
              border-radius: 5px;
            }
            h1 { color: #ff0; }
            a { 
              color: #0ff; 
              text-decoration: none;
              font-weight: bold;
              font-size: 20px;
            }
            a:hover { text-decoration: underline; }
          </style>
        </head>
        <body>
          <h1>ℹ️ Admin User Already Exists</h1>
          
          <div class="info">
            The admin user has already been created!
          </div>

          <div class="credentials">
            <strong>Use these credentials to login:</strong><br><br>
            Email: admin@brahmieduhub.in<br>
            Password: admin123
          </div>

          <div style="margin-top: 30px;">
            <a href="/leads">→ Go to Login Page</a>
          </div>
        </body>
        </html>
      `;

      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html',
          'Cache-Control': 'no-store',
        }
      });
    }

    // Other errors
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>❌ Setup Error</title>
        <style>
          body { 
            background: #0a0a0a; 
            color: #f00; 
            font-family: monospace; 
            padding: 40px;
            line-height: 1.8;
          }
          .error { 
            background: #400; 
            color: #f00; 
            padding: 20px; 
            margin: 20px 0;
            border: 2px solid #f00;
            border-radius: 5px;
          }
          h1 { color: #f00; }
          pre {
            background: #222;
            padding: 15px;
            overflow: auto;
            border: 2px solid #f00;
            border-radius: 5px;
          }
        </style>
      </head>
      <body>
        <h1>❌ Setup Failed</h1>
        
        <div class="error">
          <strong>Error:</strong><br>
          ${error?.message || 'Unknown error'}
        </div>

        <h2>Debug Info:</h2>
        <pre>${JSON.stringify(error, null, 2)}</pre>
      </body>
      </html>
    `;

    return new Response(html, {
      status: 500,
      headers: {
        'Content-Type': 'text/html',
        'Cache-Control': 'no-store',
      }
    });
  }
}
