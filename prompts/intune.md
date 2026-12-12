---
title: Intune device compliance, lock screen and PIN length
target: entra
columns: Device | OS | OS version | Ownership | Compliance state | Last sync | Policy | Lock screen required | Minimum PIN or password length | Wrong attempts before lock or wipe
---
1. Every managed device (needs a read-only Intune role):

```http
GET https://graph.microsoft.com/v1.0/deviceManagement/managedDevices?$select=deviceName,operatingSystem,osVersion,managedDeviceOwnerType,complianceState,lastSyncDateTime
```

2. Compliance policies and their password settings (`passwordRequired`, `passwordMinimumLength`, `passcodeRequired`, `passcodeMinimumLength`):

```http
GET https://graph.microsoft.com/v1.0/deviceManagement/deviceCompliancePolicies?$expand=assignments
```

3. Configuration profiles that limit wrong unlock attempts (for example `passwordSignInFailureCountBeforeFactoryReset`, `passcodeSignInFailureCountBeforeWipe`), and settings for firewall and auto-run:

```http
GET https://graph.microsoft.com/v1.0/deviceManagement/deviceConfigurations?$expand=assignments
```

4. Fill the policy columns for the policy that applies to each device. Flag devices that are non-compliant, have not synced for 30 days, or run an OS version past end of support.
