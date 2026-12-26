terraform {
  required_version = ">= 1.12.2, < 2.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "5.100.0"
    }
  }
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}
variable "region" { type = string }
variable "redis_user_group" {
  type    = string
  default = null
  validation {
    condition     = var.environment != "staging" || can(regex("^[a-zA-Z][a-zA-Z0-9-]+$", var.redis_user_group))
    error_message = "Supply a reviewed Redis user group with a disabled default user."
  }
}
variable "environment" {
  type = string
  validation {
    condition     = contains(["demo", "staging"], var.environment)
    error_message = "Only demo and staging environments are defined."
  }
}
variable "account_id" {
  type = string
  validation {
    condition     = can(regex("^[0-9]{12}$", var.account_id))
    error_message = "Supply the reviewed target account ID."
  }
}
variable "image_id" {
  type    = string
  default = null
  validation {
    condition     = var.environment != "demo" || can(regex("^ami-[0-9a-f]{17}$", var.image_id))
    error_message = "Demo requires a reviewed Linux AMI."
  }
}
provider "aws" {
  region              = var.region
  allowed_account_ids = [var.account_id]
  default_tags {
    tags = { Project = "PulseOps", Environment = var.environment }
  }
}
locals { name = "pulseops-${var.environment}" }
module "network" {
  source = "./network"
  name   = local.name
}
module "platform" {
  source           = "./platform"
  redis_user_group = var.redis_user_group
  name             = local.name
  image_id         = var.image_id
  managed          = var.environment == "staging"
  vpc_id           = module.network.vpc_id
  subnets          = module.network.subnets
}
