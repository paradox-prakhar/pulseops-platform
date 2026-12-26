variable "name" { type = string }
data "aws_availability_zones" "available" { state = "available" }
resource "aws_vpc" "app" {
  cidr_block           = "10.46.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = var.name }
}
resource "aws_default_security_group" "closed" { vpc_id = aws_vpc.app.id }
resource "aws_subnet" "private" {
  count                   = 2
  vpc_id                  = aws_vpc.app.id
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  cidr_block              = cidrsubnet(aws_vpc.app.cidr_block, 8, count.index)
  map_public_ip_on_launch = false
  tags                    = { Name = "${var.name}-private-${count.index}" }
}
output "vpc_id" { value = aws_vpc.app.id }
output "subnets" { value = aws_subnet.private[*].id }
