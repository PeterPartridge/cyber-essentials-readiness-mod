---
title: Microsoft Defender coverage and settings
target: azure
columns: Device or machine | OS | Onboarded to Defender | Antivirus on | Real-time protection on | Signature age (days) | Web protection | Last seen
---
1. Onboarding and health of every device, from Defender XDR advanced hunting (read-only):

```kusto
DeviceInfo
| summarize arg_max(Timestamp, *) by DeviceId
| project DeviceName, OSPlatform, OSVersion, OnboardingStatus, SensorHealthState, Timestamp
```

2. Antivirus, definitions and real-time protection, from threat and vulnerability management. Check that these configuration IDs mean the same in your tenant, and say which you used:

```kusto
DeviceTvmSecureConfigurationAssessment
| where ConfigurationId in ('scid-2010', 'scid-2011', 'scid-2012')
| project DeviceName, ConfigurationId, IsApplicable, IsCompliant, Timestamp
```

3. Azure machines without endpoint protection, from Defender for Cloud through Azure Resource Graph:

```kusto
securityresources
| where type == 'microsoft.security/assessments'
| where tostring(properties.displayName) has_any ('Endpoint protection', 'EDR')
| project resource = tostring(properties.resourceDetails.Id), assessment = tostring(properties.displayName), status = tostring(properties.status.code)
```

4. Say whether web protection (SmartScreen or network protection) blocks known-malicious sites, and how you checked.
