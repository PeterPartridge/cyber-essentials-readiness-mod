---
title: Internet-facing NSG and firewall rules
target: azure
columns: Subscription | Resource group | NSG or firewall | Rule | Priority | Protocol | Destination ports | Source | Business reason | Approved by
---
1. List every inbound rule that allows traffic from the internet, using Azure Resource Graph (`az graph query -q "<query>" --first 1000`, or Resource Graph Explorer):

```kusto
resources
| where type =~ 'microsoft.network/networksecuritygroups'
| mv-expand rule = properties.securityRules
| where tostring(rule.properties.direction) == 'Inbound' and tostring(rule.properties.access) == 'Allow'
| extend source = coalesce(tostring(rule.properties.sourceAddressPrefix), tostring(rule.properties.sourceAddressPrefixes))
| where source in ('*', 'Internet', '0.0.0.0/0', 'Any') or source has '0.0.0.0/0'
| project subscriptionId, resourceGroup, nsg = name, rule = tostring(rule.name),
    priority = toint(rule.properties.priority), protocol = tostring(rule.properties.protocol),
    ports = coalesce(tostring(rule.properties.destinationPortRange), tostring(rule.properties.destinationPortRanges)), source
| order by subscriptionId asc, nsg asc, priority asc
```

2. List public IP addresses and what they are attached to, so nothing reachable is missed:

```kusto
resources
| where type =~ 'microsoft.network/publicipaddresses'
| project subscriptionId, resourceGroup, name, ip = tostring(properties.ipAddress), attachedTo = tostring(properties.ipConfiguration.id)
```

3. If there is an Azure Firewall, Application Gateway or an office firewall or router, read its inbound (DNAT or port-forward) rules from its read-only view and add them to the table.
4. Flag any rule that exposes a management port (22, 3389, 5985, 5986) or a firewall admin interface to the internet.
5. For Business reason and Approved by, use the rule's description or tags if present; otherwise write UNKNOWN.
