"use client";

import { useEffect, useState } from "react";

// ⚠️ WARNING: THIS PAGE EXPOSES ALL ENVIRONMENT VARIABLES INCLUDING SECRETS!
// DELETE THIS FILE AFTER DEBUGGING!

export default function DebugEnvPage() {
  const [envData, setEnvData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/debug/env-all')
      .then(r => r.json())
      .then(data => {
        console.log('ALL ENV DATA:', data);
        setEnvData(data);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch env data:', err);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '20px', fontFamily: 'monospace' }}>
        Loading environment variables...
      </div>
    );
  }

  return (
    <div style={{ 
      padding: '20px', 
      fontFamily: 'monospace',
      background: '#000',
      color: '#0f0',
      minHeight: '100vh'
    }}>
      <div style={{ 
        background: '#f00', 
        color: '#fff', 
        padding: '20px', 
        marginBottom: '20px',
        fontWeight: 'bold',
        fontSize: '18px'
      }}>
        ⚠️ SECURITY WARNING ⚠️
        <br />
        This page exposes ALL secrets and credentials!
        <br />
        DELETE /app/debug-env/ and /app/api/debug/env-all/ AFTER DEBUGGING!
      </div>

      <h1 style={{ marginBottom: '20px' }}>🔍 Environment Variables Debug</h1>
      
      <div style={{ marginBottom: '30px' }}>
        <h2 style={{ color: '#ff0' }}>📊 Summary</h2>
        <p>Total Variables: {envData?.totalCount}</p>
        <p>Database Related: {Object.keys(envData?.databaseRelated || {}).length}</p>
      </div>

      <div style={{ marginBottom: '30px' }}>
        <h2 style={{ color: '#ff0' }}>🗄️ Database-Related Variables</h2>
        <pre style={{ 
          background: '#111', 
          padding: '15px', 
          overflow: 'auto',
          border: '2px solid #0f0'
        }}>
          {JSON.stringify(envData?.databaseRelated, null, 2)}
        </pre>
      </div>

      <div>
        <h2 style={{ color: '#ff0' }}>📋 All Environment Variables</h2>
        <pre style={{ 
          background: '#111', 
          padding: '15px', 
          overflow: 'auto',
          border: '2px solid #0f0',
          fontSize: '11px'
        }}>
          {JSON.stringify(envData?.allEnvironmentVariables, null, 2)}
        </pre>
      </div>

      <div style={{ 
        background: '#f00', 
        color: '#fff', 
        padding: '20px', 
        marginTop: '20px',
        fontWeight: 'bold'
      }}>
        ⚠️ REMEMBER TO DELETE THIS PAGE AFTER DEBUGGING! ⚠️
      </div>
    </div>
  );
}
