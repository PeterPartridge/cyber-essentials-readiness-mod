---
title: Cloud services in scope (discovery)
target: entra
columns: Service | Signs in through Entra ID | Users | Offers MFA | MFA on for users | MFA on for admins | How you know
---
1. Applications people sign in to through Entra ID:

```http
GET https://graph.microsoft.com/v1.0/servicePrincipals?$filter=tags/any(t:t eq 'WindowsAzureActiveDirectoryIntegratedApp')&$select=displayName,appId,accountEnabled&$top=999
GET https://graph.microsoft.com/v1.0/auditLogs/signIns?$filter=createdDateTime ge <date 30 days ago>&$select=appDisplayName,userPrincipalName&$top=999
```

Count distinct users per app from the sign-ins.
2. If Defender for Cloud Apps is licensed, add the discovered cloud apps report.
3. Add the cloud services I list from memory or from finance records (for example payroll, accounting, file sharing, website hosting), one row each.
4. Cyber Essentials counts every cloud service that holds or reaches organisational data as in scope. Leave nothing out because it seems small.
