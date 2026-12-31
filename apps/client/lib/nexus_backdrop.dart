import 'dart:math' as math;
import 'package:flutter/material.dart';

class NexusBackdrop extends CustomPainter {
  final bool light;
  const NexusBackdrop({required this.light});

  @override
  void paint(Canvas canvas, Size size) {
    final bounds = Offset.zero & size;
    final sky = Paint()
      ..shader = LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: light
            ? const [Color(0xfff7f6ff), Color(0xffe6eff9), Color(0xffeee8ff)]
            : const [Color(0xff101624), Color(0xff1b2940), Color(0xff281f43)],
      ).createShader(bounds);
    canvas.drawRect(bounds, sky);
    final stars = math.Random(24);
    final dot = Paint()
      ..color = light ? const Color(0xffb7b5de) : const Color(0x669eb6e7);
    for (var i = 0; i < 75; i++) {
      canvas.drawCircle(
        Offset(
          stars.nextDouble() * size.width,
          stars.nextDouble() * size.height,
        ),
        .5 + stars.nextDouble() * .7,
        dot,
      );
    }
    final ridge = Path()
      ..moveTo(0, size.height * .78)
      ..cubicTo(
        size.width * .25,
        size.height * .56,
        size.width * .45,
        size.height * .91,
        size.width * .7,
        size.height * .73,
      )
      ..quadraticBezierTo(
        size.width * .86,
        size.height * .62,
        size.width,
        size.height * .68,
      )
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(
      ridge,
      Paint()
        ..color = light ? const Color(0x337c78cc) : const Color(0x554e4b91),
    );
    final line = Paint()
      ..color = light ? const Color(0x447c78cc) : const Color(0x449f9df2)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    for (var i = 0; i < 5; i++) {
      final y = size.height * (.81 + i * .023);
      final curve = Path()
        ..moveTo(0, y)
        ..cubicTo(
          size.width * .25,
          y - size.height * .2,
          size.width * .45,
          y + size.height * .12,
          size.width * .7,
          y - size.height * .05,
        )
        ..quadraticBezierTo(
          size.width * .86,
          y - size.height * .15,
          size.width,
          y - size.height * .1,
        );
      canvas.drawPath(curve, line);
    }
  }

  @override
  bool shouldRepaint(NexusBackdrop oldDelegate) => oldDelegate.light != light;
}
