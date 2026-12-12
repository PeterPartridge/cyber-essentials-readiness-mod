---
title: Standing admin roles and account hygiene
target: entra
columns: Principal | Principal type | Role | Scope | Assignment (standing or eligible) | Dedicated admin account | Has mailbox or licence | Account enabled | Last sign-in
---
1. Standing (always-active) Entra ID role assignments, and eligible (PIM) ones:

```http
GET https://graph.microsoft.com/v1.0/roleManagement/directory/roleAssignmentScheduleInstances?$filter=assignmentType eq 'Assigned'&$expand=principal,roleDefinition
GET https://graph.microsoft.com/v1.0/roleManagement/directory/roleEligibilityScheduleInstances?$expand=principal,roleDefinition
```

2. Azure RBAC owners, contributors and user access administrators, from Azure Resource Graph:

```kusto
authorizationresources
| where type =~ 'microsoft.authorization/roleassignments'
| extend roleDefinitionId = tolower(tostring(properties.roleDefinitionId)), principalId = tostring(properties.principalId),
    principalType = tostring(properties.principalType), scope = tostring(properties.scope)
| join kind=leftouter (
    authorizationresources
    | where type =~ 'microsoft.authorization/roledefinitions'
    | project roleDefinitionId = tolower(id), roleName = tostring(properties.roleName)) on roleDefinitionId
| where roleName in ('Owner', 'Contributor', 'User Access Administrator')
| project principalId, principalType, roleName, scope
```

3. For each admin principal, say whether it is a dedicated admin account (separate from the person's everyday account) and whether it has a mailbox or licence, which would suggest it is used for email or browsing.
4. Separately, list enabled guest accounts and accounts with no sign-in for 90 days or more:

```http
GET https://graph.microsoft.com/v1.0/users?$select=userPrincipalName,userType,accountEnabled,signInActivity&$top=999
```
