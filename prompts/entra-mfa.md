---
title: Entra ID MFA registration and enforcement (users and admins)
target: entra
columns: User principal name | Is admin | MFA registered | MFA capable | Methods registered | Conditional Access policy requiring MFA | Excluded from it
---
1. Read MFA registration for every user from Microsoft Graph (needs a read-only role such as Reports Reader):

```http
GET https://graph.microsoft.com/v1.0/reports/authenticationMethods/userRegistrationDetails?$select=userPrincipalName,isAdmin,isMfaRegistered,isMfaCapable,methodsRegistered
```

PowerShell alternative: `Get-MgReportAuthenticationMethodUserRegistrationDetail -All`.

2. Read how MFA is enforced: Conditional Access policies, and whether security defaults are on:

```http
GET https://graph.microsoft.com/v1.0/identity/conditionalAccess/policies
GET https://graph.microsoft.com/v1.0/policies/identitySecurityDefaultsEnforcementPolicy
```

For each enabled policy whose grant controls require MFA (or an authentication strength), note which users, groups and roles it includes and excludes. Then fill the last two columns per user.
3. Put admins (isAdmin true) first. List break-glass accounts separately and say how they are protected.
4. For every other cloud service in scope that does not sign in through Entra ID, add one row per service saying whether MFA is enforced for users and for admins, and how you know.
