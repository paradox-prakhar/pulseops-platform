resource "aws_cloudwatch_log_group" "cluster" {
  count             = var.managed ? 1 : 0
  name              = "/aws/eks/${var.name}/cluster"
  retention_in_days = 365
}
resource "aws_eks_cluster" "private" {
  count                     = var.managed ? 1 : 0
  name                      = var.name
  role_arn                  = aws_iam_role.runtime.arn
  enabled_cluster_log_types = ["api", "audit", "authenticator", "controllerManager", "scheduler"]
  vpc_config {
    subnet_ids              = var.subnets
    endpoint_public_access  = false
    endpoint_private_access = true
    public_access_cidrs     = []
  }
  encryption_config {
    resources = ["secrets"]
    provider { key_arn = aws_kms_key.storage.arn }
  }
  depends_on = [aws_iam_role_policy_attachment.runtime, aws_cloudwatch_log_group.cluster]
}
resource "aws_security_group" "data" {
  count       = var.managed ? 1 : 0
  name_prefix = "${var.name}-data"
  description = "Allow application nodes to use private data services"
  vpc_id      = var.vpc_id
  dynamic "ingress" {
    for_each = toset(["5432", "6379"])
    content {
      description     = "Approved node group only"
      from_port       = tonumber(ingress.value)
      to_port         = tonumber(ingress.value)
      protocol        = "tcp"
      security_groups = [aws_eks_cluster.private[0].vpc_config[0].cluster_security_group_id]
    }
  }
}
resource "aws_db_subnet_group" "data" {
  count      = var.managed ? 1 : 0
  subnet_ids = var.subnets
}
resource "aws_db_instance" "postgres" {
  count                               = var.managed ? 1 : 0
  identifier                          = var.name
  engine                              = "postgres"
  instance_class                      = "db.t4g.small"
  allocated_storage                   = 30
  storage_type                        = "gp3"
  storage_encrypted                   = true
  kms_key_id                          = aws_kms_key.storage.arn
  db_subnet_group_name                = aws_db_subnet_group.data[0].name
  vpc_security_group_ids              = [aws_security_group.data[0].id]
  publicly_accessible                 = false
  username                            = "pulse_admin"
  manage_master_user_password         = true
  iam_database_authentication_enabled = true
  backup_retention_period             = 14
  enabled_cloudwatch_logs_exports     = ["postgresql", "upgrade"]
  multi_az                            = true
  deletion_protection                 = true
  copy_tags_to_snapshot               = true
  final_snapshot_identifier           = "${var.name}-final"
}
resource "aws_elasticache_subnet_group" "data" {
  count      = var.managed ? 1 : 0
  name       = var.name
  subnet_ids = var.subnets
}
variable "redis_user_group" {
  type    = string
  default = null
}
resource "aws_elasticache_replication_group" "cache" {
  count                      = var.managed ? 1 : 0
  replication_group_id       = var.name
  description                = "PulseOps private session store"
  engine                     = "redis"
  engine_version             = "7.1"
  node_type                  = "cache.t4g.small"
  num_cache_clusters         = 2
  automatic_failover_enabled = true
  multi_az_enabled           = true
  at_rest_encryption_enabled = true
  kms_key_id                 = aws_kms_key.storage.arn
  transit_encryption_enabled = true
  user_group_ids             = [var.redis_user_group]
  subnet_group_name          = aws_elasticache_subnet_group.data[0].name
  security_group_ids         = [aws_security_group.data[0].id]
}
