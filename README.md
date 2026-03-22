# lead-processing-agent

curl -X POST http://localhost:3000/api/users   -H "Content-Type: application/json"  -d '{
  "name": "Admin User", "email": "admin@e.com", "password": "admin" }'


Invoke-RestMethod -Uri "http://localhost:3000/api/users" `  -Method POST `  -ContentType "application/json" ` -Body '{"name":"Admin User","email":"admin@e.com","password":"admin"}'
