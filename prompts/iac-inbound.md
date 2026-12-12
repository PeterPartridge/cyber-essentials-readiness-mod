---
title: Infrastructure-as-code rules that open inbound ports
target: repo
columns: Repository | File | Line | Resource | Ports | Source | Protocol | Environment
---
1. In each repository, search Bicep, ARM, Terraform and similar files for rules that allow inbound traffic. For example, with git:

```sh
git grep -nE "direction[\"']?\s*[:=]\s*[\"']?Inbound" -- '*.bicep' '*.json' '*.tf'
git grep -nE "0\.0\.0\.0/0|sourceAddressPrefix[\"']?\s*[:=]\s*[\"'](\*|Internet)[\"']" -- '*.bicep' '*.json' '*.tf'
git grep -nE "ingress\s*\{|from_port|cidr_blocks" -- '*.tf'
```

2. Open each match and read the rule as data: its ports, source and protocol, and the resource it belongs to. One row per rule, not per file.
3. Flag rules that allow any source (`*`, `Internet`, `0.0.0.0/0`) and rules that expose management ports (22, 3389, 5985, 5986).
4. Fill Environment from the file path or parameters (for example prod or dev) where you can; otherwise write UNKNOWN.
