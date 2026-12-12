---
title: VM and Arc server OS versions, support status and overdue critical patches
target: azure
columns: Machine | Type | OS | OS version | Vendor end of support | Supported | Update | Severity | Released | Days outstanding
---
1. Every Azure VM and Arc-enabled server with its operating system, from Azure Resource Graph:

```kusto
resources
| where type in~ ('microsoft.compute/virtualmachines', 'microsoft.hybridcompute/machines')
| extend os = coalesce(tostring(properties.storageProfile.osDisk.osType), tostring(properties.osType)),
    osName = coalesce(tostring(properties.extended.instanceView.osName), tostring(properties.osName)),
    osVersion = coalesce(tostring(properties.extended.instanceView.osVersion), tostring(properties.osVersion)),
    image = strcat(tostring(properties.storageProfile.imageReference.offer), ' ', tostring(properties.storageProfile.imageReference.sku))
| project subscriptionId, resourceGroup, name, type, os, osName, osVersion, image
```

2. Security and critical updates released more than 14 days ago and still missing (Azure Update Manager assessment):

```kusto
patchassessmentresources
| where type has 'softwarepatches'
| extend machine = tostring(split(id, '/patchAssessmentResults/')[0]), patch = tostring(properties.patchName),
    classifications = tostring(properties.classifications), severity = tostring(properties.msrcSeverity),
    released = todatetime(properties.publishedDateTime)
| where classifications has_any ('Critical', 'Security')
| extend daysOutstanding = datetime_diff('day', now(), released)
| where daysOutstanding > 14
| project machine, patch, classifications, severity, released, daysOutstanding
| order by daysOutstanding desc
```

3. For each OS version, give the vendor's end-of-support date and say whether it is still supported. An update with no severity counts as high.
4. If Update Manager has not assessed a machine, write UNKNOWN for its updates and say so.
