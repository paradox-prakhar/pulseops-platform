variable "name" { type = string }
variable "managed" { type = bool }
variable "image_id" { type = string }
variable "vpc_id" { type = string }
variable "subnets" { type = list(string) }
resource "aws_kms_key" "storage" {
  description             = "${var.name} data encryption"
  enable_key_rotation     = true
  deletion_window_in_days = 30
}
resource "aws_ecr_repository" "app" {
  name                 = var.name
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
  encryption_configuration {
    encryption_type = "KMS"
    kms_key         = aws_kms_key.storage.arn
  }
}
resource "aws_s3_bucket" "archive" {
  bucket_prefix = "${var.name}-"
  lifecycle { prevent_destroy = true }
}
resource "aws_s3_bucket_public_access_block" "private" {
  bucket                  = aws_s3_bucket.archive.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_versioning" "history" {
  bucket = aws_s3_bucket.archive.id
  versioning_configuration { status = "Enabled" }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "archive" {
  bucket = aws_s3_bucket.archive.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.storage.arn
    }
  }
}
resource "aws_security_group" "compute" {
  name_prefix = var.name
  vpc_id      = var.vpc_id
  description = "Private application hosts without public ingress"
  egress {
    description = "HTTPS to private endpoints"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["10.46.0.0/16"]
  }
}
resource "aws_iam_role" "runtime" {
  name_prefix        = var.name
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Action = "sts:AssumeRole", Effect = "Allow", Principal = { Service = var.managed ? "eks.amazonaws.com" : "ec2.amazonaws.com" } }] })
}
resource "aws_iam_role_policy_attachment" "runtime" {
  role       = aws_iam_role.runtime.name
  policy_arn = var.managed ? "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy" : "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}
resource "aws_iam_instance_profile" "demo" {
  count = var.managed ? 0 : 1
  role  = aws_iam_role.runtime.name
}
resource "aws_instance" "demo" {
  count                       = var.managed ? 0 : 1
  ami                         = var.image_id
  instance_type               = "t3.medium"
  subnet_id                   = var.subnets[0]
  associate_public_ip_address = false
  iam_instance_profile        = aws_iam_instance_profile.demo[0].name
  vpc_security_group_ids      = [aws_security_group.compute.id]
  monitoring                  = true
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }
  root_block_device {
    encrypted   = true
    kms_key_id  = aws_kms_key.storage.arn
    volume_size = 40
    volume_type = "gp3"
  }
}
resource "aws_cloudwatch_metric_alarm" "cpu" {
  count               = var.managed ? 0 : 1
  alarm_name          = "${var.name}-cpu"
  namespace           = "AWS/EC2"
  metric_name         = "CPUUtilization"
  statistic           = "Average"
  dimensions          = { InstanceId = aws_instance.demo[0].id }
  comparison_operator = "GreaterThanThreshold"
  threshold           = 85
  evaluation_periods  = 3
  period              = 300
}
